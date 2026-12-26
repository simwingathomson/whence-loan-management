import assert from "node:assert/strict";
import test from "node:test";
import {
  authorizeOwnerCredentials,
  OwnerAuthorizationError,
  validateOwnerJwt,
  verifyOwnerInTransaction,
} from "./owner-authorization-core";

const active = { id: "owner-1", isActive: true };

function fakeTx(owner: typeof active | null, fail = false) {
  let lookups = 0;
  return {
    tx: { user: { findUnique: async () => { lookups += 1; if (fail) throw Error("db"); return owner; } } },
    lookups: () => lookups,
  };
}

test("transaction verifier distinguishes missing session, config, mismatched identity, missing/inactive account, database failure and valid owner", async (t) => {
  const missingSession = fakeTx(active);
  await assert.rejects(verifyOwnerInTransaction(missingSession.tx, undefined, "owner-1"),
    (e: unknown) => e instanceof OwnerAuthorizationError && e.status === 401);
  assert.equal(missingSession.lookups(), 0);

  const missingConfig = fakeTx(active);
  await assert.rejects(verifyOwnerInTransaction(missingConfig.tx, "owner-1", null),
    (e: unknown) => e instanceof OwnerAuthorizationError && e.status === 503);
  assert.equal(missingConfig.lookups(), 0);

  const mismatch = fakeTx(active);
  await assert.rejects(verifyOwnerInTransaction(mismatch.tx, "other", "owner-1"),
    (e: unknown) => e instanceof OwnerAuthorizationError && e.status === 403);
  assert.equal(mismatch.lookups(), 0);

  const absent = fakeTx(null);
  await assert.rejects(verifyOwnerInTransaction(absent.tx, "owner-1", "owner-1"),
    (e: unknown) => e instanceof OwnerAuthorizationError && e.status === 503);

  const inactive = fakeTx({ ...active, isActive: false });
  await assert.rejects(verifyOwnerInTransaction(inactive.tx, "owner-1", "owner-1"),
    (e: unknown) => e instanceof OwnerAuthorizationError && e.status === 403);

  const failed = fakeTx(active, true);
  await assert.rejects(verifyOwnerInTransaction(failed.tx, "owner-1", "owner-1"),
    (e: unknown) => e instanceof OwnerAuthorizationError && e.status === 503);

  const valid = fakeTx(active);
  assert.equal(await verifyOwnerInTransaction(valid.tx, "owner-1", "owner-1"), "owner-1");
  assert.equal(valid.lookups(), 1);
});

test("JWT validation clears missing, mismatched, absent and inactive owners", async () => {
  const lookup = async () => ({ isActive: true });
  assert.equal(await validateOwnerJwt("owner-1", null, lookup), null);
  assert.equal(await validateOwnerJwt(undefined, "owner-1", lookup), null);
  assert.equal(await validateOwnerJwt("other", "owner-1", lookup), null);
  assert.equal(await validateOwnerJwt("owner-1", "owner-1", async () => null), null);
  assert.equal(await validateOwnerJwt("owner-1", "owner-1", async () => ({ isActive: false })), null);
  assert.equal(await validateOwnerJwt("owner-1", "owner-1", lookup), "owner-1");
});

test("JWT database lookup errors invalidate the token", async () => {
  assert.equal(await validateOwnerJwt("owner-1", "owner-1", async () => { throw Error("db"); }), null);
});

test("credentials authenticate only the configured active account; email is only a login identifier", async () => {
  let passwordChecks = 0;
  const dependencies = {
    getOwnerId: () => "owner-1",
    findOwner: async () => ({ ...active, name: "Owner", email: "owner@example.test", passwordHash: "fake-hash" }),
    verifyPassword: async () => { passwordChecks += 1; return true; },
  };
  assert.deepEqual(await authorizeOwnerCredentials({ email: " OWNER@example.test ", password: "fake" }, dependencies), {
    id: "owner-1", name: "Owner", email: "owner@example.test",
  });
  assert.equal(await authorizeOwnerCredentials({ email: "other@example.test", password: "fake" }, dependencies), null);
  assert.equal(await authorizeOwnerCredentials({ email: "owner@example.test", password: "fake" }, { ...dependencies, getOwnerId: () => null }), null);
  assert.equal(await authorizeOwnerCredentials({ email: "owner@example.test", password: "fake" }, {
    ...dependencies, findOwner: async () => ({ ...active, email: "owner@example.test", isActive: false }),
  }), null);
  assert.equal(passwordChecks, 1);
});
