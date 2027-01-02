// Day 9 — Passed locally. Failed in CI. The test wasn't broken, the data was shared.
//
// When Playwright runs in parallel, two workers that log in as the SAME user
// or edit the SAME record will race each other. Locally (1 worker) it passes;
// in CI (many workers) it flakes. The fix: every worker/test owns its data.
//
// Pattern used here:
//   1. Unique suffix per worker + test (workerIndex + timestamp + random).
//   2. Create the record via API in setup — fast, no UI clicks.
//   3. Delete it via API in teardown, even if the test fails.
//   4. No shared accounts, no hardcoded IDs, no secrets in code.
//
// Run:
//   BASE_URL=https://your-app.example.com API_TOKEN=... npx playwright test tests/day9-isolated-test-data.spec.ts
// Without BASE_URL/API_TOKEN the test skips cleanly instead of faking a pass.

import { test, expect, type APIRequestContext } from '@playwright/test';

const BASE_URL = process.env.BASE_URL;
const API_TOKEN = process.env.API_TOKEN;

// One unique namespace per worker process, so parallel workers never collide.
function uniqueSuffix(workerIndex: number): string {
  return `w${workerIndex}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function createRecord(
  request: APIRequestContext,
  name: string,
): Promise<{ id: string }> {
  const res = await request.post(`${BASE_URL}/api/records`, {
    headers: { Authorization: `Bearer ${API_TOKEN}` },
    data: { name },
  });
  expect(res.status(), 'API setup: create isolated record').toBe(201);
  return res.json();
}

async function deleteRecord(
  request: APIRequestContext,
  id: string,
): Promise<void> {
  const res = await request.delete(`${BASE_URL}/api/records/${id}`, {
    headers: { Authorization: `Bearer ${API_TOKEN}` },
  });
  // 204 = deleted, 404 = already gone. Either way teardown must not mask
  // the real test result, so we only assert it is not a server error.
  expect(res.status(), 'API teardown: delete isolated record').toBeLessThan(500);
}

test.describe('Day 9: isolated test data per worker', () => {
  test.skip(!BASE_URL || !API_TOKEN, 'Set BASE_URL and API_TOKEN to run against a real API');

  test('each test creates, verifies and cleans up its own record', async ({ request }, testInfo) => {
    // Unique name ties this record to this worker + this test only.
    // A failure screenshot/trace then points at data nobody else touched.
    const name = `qa-lab-day9-${uniqueSuffix(testInfo.workerIndex)}`;
    const record = await createRecord(request, name);

    try {
      const res = await request.get(`${BASE_URL}/api/records/${record.id}`, {
        headers: { Authorization: `Bearer ${API_TOKEN}` },
      });
      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(body.name).toBe(name);
    } finally {
      // finally = cleanup runs even when an assertion above fails,
      // so CI never accumulates orphaned records from red runs.
      await deleteRecord(request, record.id);
    }
  });

  test('two records created in parallel do not share state', async ({ request }, testInfo) => {
    const a = await createRecord(request, `qa-lab-day9-a-${uniqueSuffix(testInfo.workerIndex)}`);
    const b = await createRecord(request, `qa-lab-day9-b-${uniqueSuffix(testInfo.workerIndex)}`);
    try {
      // The whole point: distinct IDs, so editing/deleting one
      // can never change what the other test observes.
      expect(a.id).not.toBe(b.id);
    } finally {
      await deleteRecord(request, a.id);
      await deleteRecord(request, b.id);
    }
  });
});
