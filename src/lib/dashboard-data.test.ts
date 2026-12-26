import assert from "node:assert/strict";
import test from "node:test";
import { loadDashboardData } from "./dashboard-data";

function fakeSource() {
  const calls: string[] = [];
  return {
    calls,
    loadOwner: async () => { calls.push("owner"); return { name: "Owner", email: "owner@example.test" }; },
    countClients: async () => { calls.push("clients"); return 0; },
    loadActiveLoans: async () => { calls.push("loans"); return { count: 0, outstanding: null }; },
    loadTodayCollections: async () => { calls.push("payments"); return null; },
  };
}

test("dashboard authorization denies before any protected read for 401 and 403", async () => {
  for (const status of [401, 403] as const) {
    const source = fakeSource();
    const result = await loadDashboardData({
      authorize: async () => ({ authorized: false, status }),
      ...source,
    });
    assert.deepEqual(result, { kind: "denied", status });
    assert.deepEqual(source.calls, []);
  }
});

test("dashboard authorization and data failures return unavailable without partial metrics", async () => {
  const source = fakeSource();
  assert.deepEqual(await loadDashboardData({
    authorize: async () => ({ authorized: false, status: 503 }), ...source,
  }), { kind: "unavailable" });
  assert.deepEqual(source.calls, []);

  const failed = await loadDashboardData({
    authorize: async () => ({ authorized: true, ownerId: "owner" }),
    ...source,
    loadTodayCollections: async () => { throw Error("database detail"); },
  });
  assert.deepEqual(failed, { kind: "unavailable" });
});

test("successful zero aggregates are returned as genuine zero metrics", async () => {
  const source = fakeSource();
  const result = await loadDashboardData({
    authorize: async () => ({ authorized: true, ownerId: "owner" }),
    ...source,
  });
  assert.deepEqual(result, {
    kind: "ready",
    data: {
      owner: { name: "Owner", email: "owner@example.test" },
      clients: 0,
      activeLoans: 0,
      outstanding: "0.00",
      today: "0.00",
    },
  });
});
