import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = (path: string) => readFileSync(path, "utf8");

test("Auth.js delegates credentials and JWT checks to injectable owner policy, retains eight-hour sessions", () => {
  const auth = source("src/auth.ts");
  assert.match(auth, /authorizeOwnerCredentials\(credentials/);
  assert.match(auth, /validateOwnerJwt\(/);
  assert.match(auth, /maxAge:\s*8\s*\*\s*60\s*\*\s*60/);
  assert.match(auth, /where:\s*\{\s*id:\s*ownerId\s*\}/);
  assert.doesNotMatch(auth, /role\s*===|role\s*!==|email\s*===\s*ownerId/);
});

test("production authorization adapter remains server-only and keeps Auth.js/database access at the boundary", () => {
  const adapter = source("src/lib/owner-authorization.ts");
  assert.match(adapter, /^import\s+["']server-only["']/);
  assert.match(adapter, /from\s+["']@\/auth["']/);
  assert.match(adapter, /from\s+["']@\/lib\/prisma["']/);
  assert.match(adapter, /verifyOwnerCore\(tx,\s*sessionUserId,\s*ownerId\)/);
});

test("payment APIs perform owner preflight before each production mutation and cron stays independent", () => {
  const routes = [
    ["src/app/api/payments/route.ts", "recordPayment"],
    ["src/app/api/payments/[id]/route.ts", "editPayment"],
    ["src/app/api/payments/[id]/reverse/route.ts", "reversePayment"],
  ] as const;
  for (const [path, mutation] of routes) {
    const route = source(path);
    assert.ok(route.indexOf("requirePaymentAccess()") < route.indexOf(`${mutation}(`), `${path} must preflight before ${mutation}`);
    assert.match(route, /if\s*\(!access\.authorized\)[\s\S]*?status:\s*access\.status/);
  }
  const cron = source("src/app/api/cron/notifications/route.ts");
  assert.match(cron, /process\.env\.CRON_SECRET/);
  assert.doesNotMatch(cron, /requireOwnerAccess|requirePaymentAccess|WHENCE_OWNER_USER_ID/);
});

test("only production payment functions are exported and all use the private owner transaction boundary", () => {
  const payments = source("src/lib/payments.ts");
  const exports = [...payments.matchAll(/export\s+async\s+function\s+(\w+)/g)].map((match) => match[1]);
  assert.deepEqual(exports.sort(), ["editPayment", "recordPayment", "reversePayment"]);
  assert.equal((payments.match(/withOwnerSerializableTransaction\(/g) ?? []).length, 3);
  assert.match(payments, /runOwnerSerializableTransaction/);
  assert.match(payments, /isolationLevel:\s*Prisma\.TransactionIsolationLevel\.Serializable/);
  assert.equal((payments.match(/userId:\s*ownerId/g) ?? []).length, 3);
  assert.match(payments, /error\.code\s*===\s*"P2034"/);
});
test("staging login bypass is restricted to the exact staging Preview deployment", () => {
  const deployment = source("src/lib/deployment-environment.ts");
  const adapter = source("src/lib/owner-authorization.ts");

  // Confirm the exact staging project and Preview environment are required.
  assert.match(
    deployment,
    /VERCEL_PROJECT_ID === STAGING_PROJECT_ID/
  );
  assert.match(
    deployment,
    /VERCEL_ENV === "preview"/
  );
  assert.match(
    deployment,
    /prj_yjkCImFRjXluUWVLHTGBXOg49vho/
  );

  // Confirm staging uses its configured test identity.
  assert.match(
    adapter,
    /if \(isStagingDeployment\(\)\) \{\s*return getConfiguredStagingUserId\(\);/
  );

  // Confirm Production retains its configured owner identity.
  assert.match(
    adapter,
    /isStagingDeployment\(\)\s*\?\s*getConfiguredStagingUserId\(\)\s*:\s*getConfiguredOwnerId\(\)/
  );

  // Confirm missing staging identity is rejected.
  assert.match(adapter, /if \(!stagingUserId\)/);

  // Confirm the shared transaction verifier still checks the database identity.
  assert.match(
    adapter,
    /verifyOwnerCore\(tx,\s*sessionUserId,\s*ownerId\)/
  );
});