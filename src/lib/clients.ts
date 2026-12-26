import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  getAuthenticatedSessionUserId,
  verifyOwnerInTransaction,
} from "@/lib/owner-authorization";
import { runOwnerSerializableTransaction } from "@/lib/owner-serializable-runner";

export type NewClientInput = {
  firstName: string;
  lastName: string;
  phone?: string;
  nationalId?: string;
  address?: string;
  districtId: string;
  agentId?: string;
  agentName?: string;
};

export async function registerClient(input: NewClientInput) {
  const sessionUserId = await getAuthenticatedSessionUserId();

  return runOwnerSerializableTransaction<Prisma.TransactionClient, {
    id: string;
    clientNumber: string;
    firstName: string;
    lastName: string;
  }>({
    sessionUserId,
    transaction: (callback) =>
      prisma.$transaction(callback, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      }),
    verifyOwner: (tx, userId) => verifyOwnerInTransaction(tx, userId),
    operation: async (tx) => {
      const district = await tx.district.findUnique({
        where: { id: input.districtId },
      });

      if (!district) throw new Error("INVALID_DISTRICT");

      if (input.agentId) {
        const agent = await tx.loanAgent.findFirst({
          where: {
            id: input.agentId,
            districtId: input.districtId,
          },
        });

        if (!agent) throw new Error("INVALID_AGENT");
      }

      const latestClient = await tx.client.findFirst({
        orderBy: { clientNumber: "desc" },
        select: { clientNumber: true },
      });

      const lastNumber = Number(latestClient?.clientNumber.match(/\d+$/)?.[0] ?? 0);
      const clientNumber = `WHC-${String(lastNumber + 1).padStart(4, "0")}`;

      const client = await tx.client.create({
        data: {
          clientNumber,
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          phone: input.phone || null,
          nationalId: input.nationalId || null,
          address: input.address || null,
          districtId: input.districtId,
          agentId: input.agentId || null,
          agentName: input.agentId ? null : input.agentName?.trim() || null,
        },
        select: {
          id: true,
          clientNumber: true,
          firstName: true,
          lastName: true,
        },
      });

      return client;
    },
    isSerializationConflict: (error) =>
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2034",
  });
}