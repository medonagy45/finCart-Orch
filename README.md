# The Atomic Order Orchestrator

**A resilient, bidirectional synchronization engine bridging Shopify and Fincart logistics backend.**

## Description

The Atomic Order Orchestrator ensures eventual consistency between Shopify and Fincart. It handles high-volume data drift, ensures strict idempotency, respects API rate limits, and provides tools for manual resolution of state conflicts.

## Quick Start Guide

Follow these steps to get the system up and running:

1.  **Start Infrastructure:**
    Launch the Redis and PostgreSQL containers.
    ```bash
    docker-compose up -d
    ```

2.  **Start Backend:**
    Install dependencies and start the NestJS server.
    ```bash
    cd backend
    npm install
    npm run start:dev
    ```

3.  **Start Frontend:**
    Install dependencies and start the Next.js client.
    ```bash
    cd frontend
    npm install
    npm run dev
    ```

## Architecture Overview

This project is built using an Event-Driven Architecture:

*   **Backend:** NestJS (Node.js) - Handles business logic, API endpoints, and worker processes.
*   **Queue System:** BullMQ & Redis - Manages event ingestion, processing queues, and rate limiting.
*   **Database:** PostgreSQL - Stores order state, sync events, and idempotency logs.
*   **Frontend:** Next.js (React) - Provides a real-time dashboard and conflict resolution UI using Server-Sent Events (SSE).

For a deep dive into the system design, please refer to [ARCHITECTURE.md](./ARCHITECTURE.md).

## Testing

To verify the system's resilience and conflict resolution capabilities, you can run the chaos test script.

**Run Chaos Test:**
```bash
cd backend
npx ts-node scripts/chaos-test.ts