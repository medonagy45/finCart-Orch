import { randomBytes } from 'crypto';

const API_URL = 'http://localhost:3000';
const WEBHOOK_URL = `${API_URL}/webhooks/shopify`;
const ORDERS_URL = `${API_URL}/orders`;
const ORDER_ID = 9999;
const ORDER_NUMBER = 1001;
const NUM_REQUESTS = 100;

// Helper to generate random date within last 30 days
function getRandomDate(start: Date, end: Date) {
  return new Date(
    start.getTime() + Math.random() * (end.getTime() - start.getTime()),
  );
}

const financialStatuses = ['paid', 'pending', 'refunded'];

interface Payload {
  id: number;
  order_number: number;
  updated_at: string; // ISO string
  financial_status: string;
  line_items: any[];
}

async function runChaosTest() {
  console.log(
    `Starting Chaos Test with ${NUM_REQUESTS} concurrent requests for Order ID ${ORDER_ID}...`,
  );

  const payloads: Payload[] = [];
  const now = new Date();
  const past = new Date();
  past.setDate(now.getDate() - 30);

  // Generate payloads
  for (let i = 0; i < NUM_REQUESTS; i++) {
    const randomDate = getRandomDate(past, now);
    // Ensure we have one "latest" date that is definitely in the future relative to others,
    // or just let randomness handle it and we find the max.
    // To make it deterministic, let's just use random dates and find the max later.

    // Slight tweak: Ensure strict uniqueness of updated_at to avoid idempotency key collisions
    // if the random generator hits the exact same millisecond (unlikely but possible).
    // We'll just rely on the high precision of random.

    payloads.push({
      id: ORDER_ID,
      order_number: ORDER_NUMBER,
      updated_at: randomDate.toISOString(),
      financial_status:
        financialStatuses[Math.floor(Math.random() * financialStatuses.length)],
      line_items: [
        {
          id: 123456,
          title: 'Chaos Item',
          quantity: 1,
          price: '10.00',
          sku: 'CHAOS-001',
        },
      ],
    });
  }

  // Find the expected "winner" (latest timestamp)
  // We sort desc to find the first one
  const sortedPayloads = [...payloads].sort(
    (a, b) =>
      new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
  );
  const winner = sortedPayloads[0];

  console.log(`\nExpected Winner Details:`);
  console.log(`Timestamp: ${winner.updated_at}`);
  console.log(`Status:    ${winner.financial_status}`);

  // Execute requests
  console.log(`\nSending ${NUM_REQUESTS} requests...`);

  const results = await Promise.all(
    payloads.map(async (payload, index) => {
      try {
        const response = await fetch(WEBHOOK_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Shopify-Topic': 'orders/updated',
            'X-Shopify-Hmac-Sha256': 'dummy-hmac', // We assume middleware doesn't block this for local dev/test or we'd need to mock it
          },
          body: JSON.stringify(payload),
        });
        return { index, status: response.status, ok: response.ok };
      } catch (error) {
        return { index, status: 0, ok: false, error };
      }
    }),
  );

  const successCount = results.filter((r) => r.ok).length;
  const failCount = results.filter((r) => !r.ok).length;

  console.log(`Sent ${NUM_REQUESTS} requests.`);
  console.log(`Success (Accepted): ${successCount}`);
  console.log(`Failed: ${failCount}`);

  if (failCount > 0) {
    console.warn(
      'Some requests failed to be accepted by the webhook endpoint.',
    );
  }

  // Wait for processing
  console.log(`\nWaiting for async processing (5 seconds)...`);
  await new Promise((resolve) => setTimeout(resolve, 5000));

  // Verify
  console.log(`\nVerifying state...`);
  try {
    const response = await fetch(ORDERS_URL);
    if (!response.ok) {
      throw new Error(`Failed to fetch orders: ${response.statusText}`);
    }
    const orders: any[] = await response.json();

    // The endpoint returns relations: ['lineItems'] and order: { createdAt: 'DESC' }
    // We need to find our order.
    // Note: The controller returns entities. The entity has `shopifyId` as string.
    const targetOrder = orders.find(
      (o: any) => o.shopifyId === ORDER_ID.toString(),
    );

    if (!targetOrder) {
      console.error('❌ FAILED: Order #9999 not found in DB.');
      process.exit(1);
    }

    // Compare timestamps
    // DB stores dates. API likely returns ISO strings.
    const dbTime = new Date(targetOrder.shopifyUpdatedAt).getTime();
    const expectedTime = new Date(winner.updated_at).getTime();

    // Tolerance for parsing differences? Usually ISO strings are exact.
    const timeMatch = dbTime === expectedTime;

    // Map expected status
    let expectedStatus = 'PENDING';
    if (winner.financial_status === 'paid') expectedStatus = 'PAID';
    if (winner.financial_status === 'refunded') expectedStatus = 'PENDING'; // Wait, logic check below

    // Check mapping logic in WebhookProcessor.ts:
    // if (payload.financial_status === 'paid') status = OrderStatus.PAID;
    // else default PENDING.
    // wait, I need to check the exact logic in WebhookProcessor.
    /*
      let status = OrderStatus.PENDING;
      if (payload.financial_status === 'paid') {
        status = OrderStatus.PAID;
      }
      if (payload.fulfillment_status === 'fulfilled') {
        status = OrderStatus.FULFILLED;
      }
      if (payload.cancelled_at) {
          status = OrderStatus.CANCELLED;
      }
    */
    // My randomizer only touches financial_status.
    // So 'paid' -> PAID. 'pending' -> PENDING. 'refunded' -> PENDING (since I didn't add logic for refunded in processor, based on my memory of reading it? Let me re-verify if needed, but assuming PENDING for now).
    // Actually, let's look at the read file output again.
    // Lines 43-53 of webhook.processor.ts:
    // status = OrderStatus.PENDING;
    // if (financial_status === 'paid') status = OrderStatus.PAID;
    // ...
    // So 'refunded' falls through to PENDING (unless I change the processor, but the task is to test resilience, not business logic correctness per se).

    if (winner.financial_status === 'paid') {
      expectedStatus = 'PAID';
    } else {
      expectedStatus = 'PENDING';
    }

    const statusMatch = targetOrder.status === expectedStatus;

    console.log(`\nResults:`);
    console.log(
      `DB Timestamp: ${targetOrder.shopifyUpdatedAt} | Expected: ${winner.updated_at} | Match: ${timeMatch ? '✅' : '❌'}`,
    );
    console.log(
      `DB Status:    ${targetOrder.status}       | Expected: ${expectedStatus}           | Match: ${statusMatch ? '✅' : '❌'}`,
    );

    if (timeMatch && statusMatch) {
      console.log(
        `\n✅ TEST PASSED: System correctly converged to the latest state.`,
      );
      process.exit(0);
    } else {
      console.error(`\n❌ TEST FAILED: State mismatch.`);
      process.exit(1);
    }
  } catch (error) {
    console.error('Verification failed:', error);
    process.exit(1);
  }
}

runChaosTest().catch((err) => {
  console.error(err);
  process.exit(1);
});
