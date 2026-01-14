# The Atomic Order Orchestrator - System Architecture

## 1. Executive Summary

The **Atomic Order Orchestrator** is a resilient, bidirectional synchronization engine bridging Shopify and the Fincart logistics backend. Its primary mission is to maintain eventual consistency between the two systems while handling high-volume data drift, ensuring strict idempotency, respecting API rate limits, and providing tools for manual resolution of state conflicts.

**Core Stack:**
- **Backend:** NestJS (Node.js)
- **Database:** PostgreSQL
- **Queue/Broker:** Redis (via BullMQ)
- **Frontend:** Next.js (React)

---

## 2. System Design Schema

The system adopts an **Event-Driven Architecture** to decouple ingestion from processing. This ensures that spikes in Shopify webhooks or Fincart updates do not overwhelm the processing workers or external APIs.

### 2.1 High-Level Data Flow

```mermaid
graph LR
    subgraph "Shopify Side"
        SW[Shopify Webhook] --> |HTTP POST| API[NestJS API Gateway]
    end

    subgraph "Ingestion Layer"
        API --> |Validate & Enqueue| Q_IN[Redis Queue: 'incoming-events']
    end

    subgraph "Processing Layer (Workers)"
        Q_IN --> |Pop Job| W_SYNC[Sync Worker]
        W_SYNC --> |Read/Write| DB[(PostgreSQL)]
        W_SYNC --> |Check Lock| R_LOCK[Redis Locks]
        W_SYNC --> |API Call| FC[Fincart API]
        W_SYNC --> |Update Status| Q_OUT[Redis Queue: 'outgoing-updates']
    end

    subgraph "Fincart Side"
        Q_OUT --> |Pop Job| W_PUSH[Push Worker]
        W_PUSH --> |API Call| SP_API[Shopify API]
    end
```

### 2.2 Component Breakdown

1.  **Ingestion API (Webhook Receiver):**
    - **Role:** Minimal processing. Validates HMAC signature from Shopify.
    - **Action:** Wraps the payload into a standardized `SyncJob` object and pushes it to the `incoming-events` queue.
    - **Response:** Returns `200 OK` to Shopify immediately to prevent webhook retries/timeouts.

2.  **Message Bus (Redis/BullMQ):**
    - **Queues:**
        - `incoming-events`: Raw webhooks or Fincart signals waiting to be processed.
        - `outgoing-updates`: Confirmed state changes waiting to be pushed to the external partner (Shopify or Fincart).
        - `dead-letter-queue (DLQ)`: Failed jobs that exceeded retry attempts (for manual inspection).

3.  **Sync Worker (The Brain):**
    - **Role:** Determines the "Source of Truth".
    - **Logic:** Fetches the local order state, compares it with the incoming event, and applies **Business Logic Conflict Resolution**.
    - **Concurrency:** Uses Redis Distributed Locks (`Redlock`) on the `order_id` to ensure two events for the same order are processed sequentially, not in parallel.

---

## 3. Concurrency & Integrity Strategy

Handling high-volume data drift requires a robust strategy for out-of-order events and concurrent updates.

### 3.1 Handling Out-of-Order Events (The "Time Travel" Problem)
*Scenario: We receive "Order Fulfilled" (t2) before "Order Created" (t1).*

**Strategy: Buffer & Retry**
1.  **Version Checking:** Every Order entity in the DB has a `shopify_version` (updated_at timestamp from Shopify).
2.  **Logic:**
    - If an incoming event's `updated_at` < `current_local_version`, strictly **discard** as stale.
    - If "Fulfilled" arrives but the Order doesn't exist locally:
        - **Action:** Throw a specific `TemporaryDependencyException`.
        - **Queue Behavior:** BullMQ catches this and puts the job into a "delayed retry" bucket (backoff: 10s, 30s, 1m).
        - This gives the "Order Created" event time to arrive and be processed.

### 3.2 Idempotency (The "Double Spend" Problem)
*Scenario: Shopify sends the same webhook twice due to a timeout.*

**Strategy: Idempotency Keys**
- **Key Generation:** `IDEM_KEY = Hash(source + event_id + status + timestamp)`
- **Mechanism:**
    1.  Check `IdempotencyLog` table in DB for existence of `IDEM_KEY`.
    2.  If exists, mark job as `DUPLICATE` and finish.
    3.  If new, create a transaction:
        - Insert `IdempotencyLog` record.
        - Perform Order Update.
        - **Commit Atomically.**

### 3.3 Chaos Resistance (Conflict Resolution)
*Scenario: User cancels on Shopify while Warehouse packs in Fincart.*

**Strategy: State Precedence Matrix**
We define a rigid hierarchy of truth depending on the field:
- **Financials (Paid/Refunded):** Shopify is always Truth.
- **Logistics (Shipped/Tracking):** Fincart is always Truth.
- **Cancellations:**
    - If Fincart status is `< PACKED`, allow Cancel.
    - If Fincart status is `>= PACKED`, reject Cancel, alert "Merge Conflict" UI, and notify Customer Service.

---

## 4. Rate-Limit Management

Shopify has a leaky bucket limit (e.g., 4 requests/sec).

**Strategy: Redis-Backed Token Bucket (Throttler)**

1.  **Queue Partitioning:**
    - All outgoing Shopify API calls go into a specific `shopify-write-queue`.
2.  **Rate Limited Worker:**
    - This worker is configured with BullMQ's `limiter` setting.
    - `max: 2` (requests), `duration: 1000` (ms).
    - This ensures we never exceed the API limit, regardless of how many parallel workers are running, as the rate limiting is managed centrally by Redis.
3.  **Header Parsing:**
    - The worker inspects `X-Shopify-Shop-Api-Call-Limit` headers. If the bucket is nearly full, the worker dynamically pauses the queue for a cooldown period.

---

## 5. Database Schema (PostgreSQL)

We need a schema that supports versioning and audit trails.

### 5.1 Entities (ER Diagram)

```mermaid
erDiagram
    ORDER ||--o{ ORDER_LINE_ITEM : contains
    ORDER ||--o{ SYNC_EVENT : logs
    ORDER ||--o{ IDEMPOTENCY_LOG : checks

    ORDER {
        string id PK "Internal UUID"
        string shopify_id "External ID (Indexed)"
        string fincart_id "External ID (Indexed)"
        string shopify_order_number
        enum status "PENDING, PAID, FULFILLED, CANCELLED, CONFLICT"
        jsonb raw_shopify_payload "Snapshot of last valid state"
        timestamp shopify_updated_at "For versioning"
        timestamp last_synced_at
    }

    SYNC_EVENT {
        string id PK
        string order_id FK
        string source "SHOPIFY | FINCART"
        string event_type "ORDER_CREATED, FULFILLMENT_UPDATE"
        string status "PROCESSED, FAILED, IGNORED"
        string error_message
        timestamp created_at
    }

    IDEMPOTENCY_LOG {
        string key PK "Hash of event details"
        timestamp created_at "TTL of 7 days"
    }
```

---

## 6. Frontend Architecture

### 6.1 "Live Logistics Feed"
- **Technology:** **Server-Sent Events (SSE)**.
- **Why SSE?** We only need unidirectional updates (Server -> Client) for the feed, which is lighter on connection limits than WebSockets.
- **Flow:**
    1.  Next.js client subscribes to `/api/sse/stream`.
    2.  NestJS uses an `EventEmitter` that triggers whenever a Sync Worker successfully processes a job.
    3.  The event is pushed to the Redis Pub/Sub channel `live-feed`.
    4.  API instances subscribe to Redis and push the event down the open SSE connections.

### 6.2 "Merge Conflict" Resolution UI
- **Purpose:** Handling the "Chaos" scenarios (e.g., Late Cancellation).
- **Interface:**
    - **Left Column:** Shopify State (JSON/Visual).
    - **Right Column:** Fincart State (JSON/Visual).
    - **Center:** "Resolution Actions"
        - [Button] **"Force Push to Fincart"** (Overwrites warehouse state - dangerous).
        - [Button] **"Force Push to Shopify"** (Updates Shopify to match warehouse).
        - [Button] **"Mark Resolved"** (Acknowledges manual fix).
- **Backend Action:** These buttons trigger a specific `ForceSyncJob` with high priority in the queue, bypassing version checks.
