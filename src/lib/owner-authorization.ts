import "server-only";

import type { Prisma } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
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

function getConfiguredOwnerId() {
  const ownerId = process.env.WHENCE_OWNER_USER_ID?.trim();
  if (!ownerId) {
    throw new OwnerAuthorizationError(503, "Owner authorization is unavailable.");
  }
  return ownerId;
}

export async function getAuthenticatedSessionUserId(): Promise<string> {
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

export async function verifyOwnerInTransaction(
  tx: Prisma.TransactionClient,
  sessionUserId: string | undefined
): Promise<string> {
  let ownerId: string;
  try {
    ownerId = getConfiguredOwnerId();
  } catch (error) {
    if (error instanceof OwnerAuthorizationError) throw error;
    throw new OwnerAuthorizationError(503, "Owner authorization is unavailable.");
  }
  return verifyOwnerCore(tx, sessionUserId, ownerId);
}

export async function requireOwnerAccess(): Promise<OwnerAccessResult> {
  try {
    const sessionUserId = await getAuthenticatedSessionUserId();
    const ownerId = await prisma.$transaction((tx) =>
      verifyOwnerInTransaction(tx, sessionUserId)
    );
    return { authorized: true, ownerId };
  } catch (error) {
    if (error instanceof OwnerAuthorizationError) {
      return { authorized: false, status: error.status, message: error.message };
    }
    return {
      authorized: false,
      status: 503,
      message: "Owner authorization is unavailable.",
    };
  }
}
