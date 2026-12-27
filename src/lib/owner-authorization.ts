import "server-only";

import type { Prisma } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { isStagingDeployment } from "@/lib/deployment-environment";
import {
  OwnerAuthorizationError,
  verifyOwnerInTransaction as verifyOwnerCore,
  type OwnerAuthorizationStatus,
} from "@/lib/owner-authorization-core";

export { OwnerAuthorizationError } from "@/lib/owner-authorization-core";
export type { OwnerAuthorizationStatus } from "@/lib/owner-authorization-core";

export type OwnerAccessResult =
  | { authorized: true; ownerId: string }
  | { authorized: false; status: OwnerAuthorizationStatus; message: string };

// Retrieve the configured Production owner identity.
function getConfiguredOwnerId() {
  const ownerId = process.env.WHENCE_OWNER_USER_ID?.trim();

  if (!ownerId) {
    throw new OwnerAuthorizationError(503, "Owner authorization is unavailable.");
  }

  return ownerId;
}

// Retrieve the shared audit identity configured for Staging.
function getConfiguredStagingUserId() {
  const stagingUserId = process.env.WHENCE_STAGING_TEST_USER_ID?.trim();

  if (!stagingUserId) {
    throw new OwnerAuthorizationError(503, "Staging test identity is unavailable.");
  }

  return stagingUserId;
}

// Staging uses its test identity; Production still requires an Auth.js session.
export async function getAuthenticatedSessionUserId(): Promise<string> {
  if (isStagingDeployment()) {
    return getConfiguredStagingUserId();
  }

  let userId: string | undefined;

  try {
    const session = await auth();
    userId = session?.user?.id;
  } catch {
    throw new OwnerAuthorizationError(503, "Owner authorization is unavailable.");
  }

  if (!userId) {
    throw new OwnerAuthorizationError(401, "Authentication is required.");
  }

  return userId;
}

// Verify the correct active database identity inside the transaction.
export async function verifyOwnerInTransaction(
  tx: Prisma.TransactionClient,
  sessionUserId: string | undefined
): Promise<string> {
  const ownerId = isStagingDeployment()
  ? getConfiguredStagingUserId()
  : getConfiguredOwnerId();

return verifyOwnerCore(tx, sessionUserId, ownerId);
}

// Apply the shared authorization check before protected page operations.
export async function requireOwnerAccess(): Promise<OwnerAccessResult> {
  try {
    const sessionUserId = await getAuthenticatedSessionUserId();

    const ownerId = await prisma.$transaction((tx) =>
      verifyOwnerInTransaction(tx, sessionUserId)
    );

    return { authorized: true, ownerId };
  } catch (error) {
    if (error instanceof OwnerAuthorizationError) {
      return {
        authorized: false,
        status: error.status,
        message: error.message,
      };
    }

    return {
      authorized: false,
      status: 503,
      message: "Owner authorization is unavailable.",
    };
  }
}
