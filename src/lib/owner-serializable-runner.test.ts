import assert from "node:assert/strict";
import test from "node:test";
import { PaymentSerializationError, runOwnerSerializableTransaction } from "./owner-serializable-runner";

const conflict = { code: "P2034" };

function harness(failures: unknown[] = []) {
  const events: string[] = [];
  let attempt = 0;
  const dependency = {
    sessionUserId: "session-owner",
    transaction: async <T>(callback: (tx: { attempt: number }) => Promise<T>, options: { isolationLevel: "Serializable" }) => {
      events.push(`transaction:${options.isolationLevel}`);
      attempt += 1;
      const error = failures[attempt - 1];
      const result = await callback({ attempt });
      if (error) throw error;
      return result;
    },
    verifyOwner: async (_tx: { attempt: number }, sessionId: string) => {
      events.push(`verify:${sessionId}`);
      return "verified-owner-id";
    },
    operation: async (tx: { attempt: number }, actorId: string) => {
      events.push(`operation:${tx.attempt}:${actorId}`);
      return actorId;
    },
    isSerializationConflict: (error: unknown) => error === conflict,
  };
  return { dependency, events, attempts: () => attempt };
}

test("uses Serializable isolation and verifies before the operation with verified owner as actor", async () => {
  const h = harness();
  assert.equal(await runOwnerSerializableTransaction(h.dependency), "verified-owner-id");
  assert.deepEqual(h.events, [
    "transaction:Serializable", "verify:session-owner", "operation:1:verified-owner-id",
  ]);
});

test("retries P2034 at most twice after initial attempt and re-verifies each complete attempt", async () => {
  const h = harness([conflict, conflict]);
  await runOwnerSerializableTransaction(h.dependency);
  assert.equal(h.attempts(), 3);
  assert.equal(h.events.filter((event) => event.startsWith("verify:")).length, 3);

  const exhausted = harness([conflict, conflict, conflict]);
  await assert.rejects(runOwnerSerializableTransaction(exhausted.dependency), PaymentSerializationError);
  assert.equal(exhausted.attempts(), 3);
  assert.equal(exhausted.events.filter((event) => event.startsWith("verify:")).length, 3);
});

test("a serialization error from inside a transaction causes a complete new attempt and verification", async () => {
  let transaction = 0;
  const verified: number[] = [];
  const result = await runOwnerSerializableTransaction({
    sessionUserId: "owner",
    transaction: async <T>(callback: (tx: number) => Promise<T>) => {
      transaction += 1;
      if (transaction === 1) return callback(1);
      return callback(transaction);
    },
    verifyOwner: async (tx) => { verified.push(tx); return "owner"; },
    operation: async (_tx) => { if (transaction === 1) throw conflict; return "ok"; },
    isSerializationConflict: (error) => error === conflict,
  });
  assert.equal(result, "ok");
  assert.deepEqual(verified, [1, 2]);
});

test("does not retry authorization, validation, business-rule or duplicate errors", async () => {
  for (const error of [new Error("authorization"), new Error("validation"), new Error("business"), { code: "P2002" }]) {
    const h = harness([error]);
    await assert.rejects(runOwnerSerializableTransaction(h.dependency), (caught) => caught === error);
    assert.equal(h.attempts(), 1);
  }
});
