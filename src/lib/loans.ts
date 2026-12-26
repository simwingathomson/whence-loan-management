
import { InstallmentStatus, LoanStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  getAuthenticatedSessionUserId,
  verifyOwnerInTransaction,
} from "@/lib/owner-authorization";
import { runOwnerSerializableTransaction } from "@/lib/owner-serializable-runner";

export class LoanBusinessRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LoanBusinessRuleError";
  }
}

export type NewLoanInput = {
  clientId: string;
  agentId: string;
  principal: string;
  interestAmount: string;
  issuedAt: string;
  repaymentType: "SINGLE" | "MULTIPLE";
  installments: {
    amount: string;
    dueDate: string;
  }[];
};

export type UpdateLoanInput = {
  clientId: string;
  agentId: string;
  principal: string;
  interestAmount: string;
  issuedAt: string;
  repaymentType: "SINGLE" | "MULTIPLE";
  installments: {
    amount: string;
    dueDate: string;
  }[];
};

const zero = new Prisma.Decimal(0);

function validateMoney(value: string, field: string) {
  if (typeof value !== "string" || !/^\d+(\.\d{1,2})?$/.test(value)) {
    throw new LoanBusinessRuleError(
      `${field} must be a valid amount with up to two decimal places`
    );
  }

  const amount = new Prisma.Decimal(value);

  if (amount.lte(zero)) {
    throw new LoanBusinessRuleError(`${field} must be greater than zero`);
  }

  return amount;
}

function validateInterest(value: string) {
  if (typeof value !== "string" || !/^\d+(\.\d{1,2})?$/.test(value)) {
    throw new LoanBusinessRuleError(
      "Interest must be a valid non-negative amount"
    );
  }

  return new Prisma.Decimal(value);
}

function validateIssueDate(value: string) {
  const issuedAt = new Date(value);

  if (Number.isNaN(issuedAt.getTime())) {
    throw new LoanBusinessRuleError("Enter a valid loan issue date");
  }

  return issuedAt;
}

function validateSchedule(
  input: NewLoanInput | UpdateLoanInput,
  totalDue: Prisma.Decimal,
  issuedAt: Date
) {
  if (!Array.isArray(input.installments) || !input.installments.length) {
    throw new LoanBusinessRuleError(
      "At least one repayment instalment is required"
    );
  }

  if (
    input.repaymentType !== "SINGLE" &&
    input.repaymentType !== "MULTIPLE"
  ) {
    throw new LoanBusinessRuleError("Select a valid repayment structure");
  }

  if (
    input.repaymentType === "SINGLE" &&
    input.installments.length !== 1
  ) {
    throw new LoanBusinessRuleError(
      "Single repayment requires exactly one instalment"
    );
  }

  if (
    input.repaymentType === "MULTIPLE" &&
    input.installments.length < 2
  ) {
    throw new LoanBusinessRuleError(
      "Multiple repayment requires at least two instalments"
    );
  }

  const schedule = input.installments.map((item) => ({
    amount: validateMoney(item.amount, "Instalment amount"),
    dueDate: new Date(item.dueDate),
  }));

  if (schedule.some((item) => Number.isNaN(item.dueDate.getTime()))) {
    throw new LoanBusinessRuleError("Enter valid repayment due dates");
  }

  if (schedule.some((item) => item.dueDate <= issuedAt)) {
    throw new LoanBusinessRuleError(
      "Repayment due dates must be after the issue date"
    );
  }

  for (let index = 1; index < schedule.length; index += 1) {
    if (schedule[index].dueDate <= schedule[index - 1].dueDate) {
      throw new LoanBusinessRuleError(
        "Repayment due dates must be in chronological order"
      );
    }
  }

  const scheduledTotal = schedule.reduce(
    (sum, item) => sum.plus(item.amount),
    zero
  );

  if (!scheduledTotal.equals(totalDue)) {
    throw new LoanBusinessRuleError(
      "Instalment amounts must add up exactly to the total due"
    );
  }

  return schedule;
}

async function validateBorrowerAndAgent(
  tx: Prisma.TransactionClient,
  clientId: string,
  agentId: string
) {
  const client = await tx.client.findUnique({
    where: { id: clientId },
    select: { id: true, districtId: true },
  });

  if (!client) {
    throw new LoanBusinessRuleError("Selected borrower does not exist");
  }

  const agent = await tx.loanAgent.findFirst({
    where: {
      id: agentId,
      districtId: client.districtId,
    },
    select: { id: true },
  });

  if (!agent) {
    throw new LoanBusinessRuleError(
      "Select a valid loan agent for this borrower's district"
    );
  }

  return { client, agent };
}

export async function registerLoan(input: NewLoanInput) {
  const sessionUserId = await getAuthenticatedSessionUserId();

  return runOwnerSerializableTransaction<
    Prisma.TransactionClient,
    {
      id: string;
      loanNumber: string;
      totalDue: string;
    }
  >({
    sessionUserId,
    transaction: (callback) =>
      prisma.$transaction(callback, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      }),
    verifyOwner: (tx, userId) => verifyOwnerInTransaction(tx, userId),
    operation: async (tx, ownerId) => {
      const principal = validateMoney(input.principal, "Principal");
      const interestAmount = validateInterest(input.interestAmount);
      const totalDue = principal.plus(interestAmount);
      const issuedAt = validateIssueDate(input.issuedAt);

      const { client, agent } = await validateBorrowerAndAgent(
        tx,
        input.clientId,
        input.agentId
      );

      const schedule = validateSchedule(input, totalDue, issuedAt);

      const latestLoan = await tx.loan.findFirst({
        orderBy: { loanNumber: "desc" },
        select: { loanNumber: true },
      });

      const lastNumber = Number(
        latestLoan?.loanNumber.match(/\d+$/)?.[0] ?? 0
      );

      const loanNumber = `WHL-${String(lastNumber + 1).padStart(4, "0")}`;

      const loan = await tx.loan.create({
        data: {
          loanNumber,
          clientId: client.id,
          agentId: agent.id,
          principal,
          interestRate: zero,
          interestAmount,
          totalDue,
          outstandingBalance: totalDue,
          issuedAt,
          dueAt: schedule[schedule.length - 1].dueDate,
          status: LoanStatus.ACTIVE,
          installments: {
            create: schedule.map((item, index) => ({
              sequence: index + 1,
              dueDate: item.dueDate,
              amountDue: item.amount,
              balance: item.amount,
              status: InstallmentStatus.PENDING,
            })),
          },
        },
        select: {
          id: true,
          loanNumber: true,
          totalDue: true,
        },
      });

      await tx.auditLog.create({
        data: {
          entityType: "Loan",
          entityId: loan.id,
          action: "CREATED",
          after: {
            loanNumber: loan.loanNumber,
            clientId: client.id,
            agentId: agent.id,
            principal: principal.toFixed(2),
            interestAmount: interestAmount.toFixed(2),
            totalDue: totalDue.toFixed(2),
          },
          userId: ownerId,
        },
      });

      return {
        id: loan.id,
        loanNumber: loan.loanNumber,
        totalDue: loan.totalDue.toFixed(2),
      };
    },
    isSerializationConflict: (error) =>
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2034",
  });
}

export async function updateLoan(
  loanId: string,
  input: UpdateLoanInput
) {
  const sessionUserId = await getAuthenticatedSessionUserId();

  return runOwnerSerializableTransaction<
    Prisma.TransactionClient,
    { id: string }
  >({
    sessionUserId,
    transaction: (callback) =>
      prisma.$transaction(callback, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      }),
    verifyOwner: (tx, userId) => verifyOwnerInTransaction(tx, userId),
    operation: async (tx, ownerId) => {
      const loan = await tx.loan.findUnique({
        where: { id: loanId },
        include: {
          installments: {
            orderBy: { sequence: "asc" },
          },
        },
      });

      if (!loan) {
        throw new LoanBusinessRuleError("Loan not found");
      }

      const paymentExists = await tx.payment.findFirst({
        where: { loanId },
        select: { id: true },
      });

      const hasPaymentHistory = Boolean(paymentExists);

      const principal = validateMoney(input.principal, "Principal");
      const interestAmount = validateInterest(input.interestAmount);
      const totalDue = principal.plus(interestAmount);
      const issuedAt = validateIssueDate(input.issuedAt);

      const { client, agent } = await validateBorrowerAndAgent(
        tx,
        input.clientId,
        input.agentId
      );

      const schedule = validateSchedule(input, totalDue, issuedAt);

      if (hasPaymentHistory) {
        const scheduleUnchanged =
          schedule.length === loan.installments.length &&
          schedule.every(
            (item, index) =>
              item.amount.equals(loan.installments[index].amountDue) &&
              item.dueDate.getTime() ===
                loan.installments[index].dueDate.getTime()
          );

        const lockedDetailsUnchanged =
          input.clientId === loan.clientId &&
          issuedAt.getTime() === loan.issuedAt.getTime() &&
          principal.equals(loan.principal) &&
          interestAmount.equals(loan.interestAmount) &&
          scheduleUnchanged;

        if (!lockedDetailsUnchanged) {
          throw new LoanBusinessRuleError(
            "Borrower, issue date, principal, interest and repayment schedule cannot be changed after a repayment has been recorded"
          );
        }

        await tx.loan.update({
          where: { id: loanId },
          data: {
            agentId: agent.id,
          },
        });
      } else {
        await tx.repaymentInstallment.deleteMany({
          where: { loanId },
        });

        await tx.loan.update({
          where: { id: loanId },
          data: {
            clientId: client.id,
            agentId: agent.id,
            principal,
            interestAmount,
            totalDue,
            outstandingBalance: totalDue,
            issuedAt,
            dueAt: schedule[schedule.length - 1].dueDate,
            installments: {
              create: schedule.map((item, index) => ({
                sequence: index + 1,
                dueDate: item.dueDate,
                amountDue: item.amount,
                balance: item.amount,
                status: InstallmentStatus.PENDING,
              })),
            },
          },
        });
      }

      await tx.auditLog.create({
        data: {
          entityType: "Loan",
          entityId: loanId,
          action: "UPDATED",
          before: {
            clientId: loan.clientId,
            agentId: loan.agentId,
            principal: loan.principal.toString(),
            interestAmount: loan.interestAmount.toString(),
            issuedAt: loan.issuedAt.toISOString(),
            installments: loan.installments.map((item) => ({
              amount: item.amountDue.toString(),
              dueDate: item.dueDate.toISOString(),
            })),
          },
          after: {
            clientId: hasPaymentHistory ? loan.clientId : client.id,
            agentId: agent.id,
            principal: hasPaymentHistory
              ? loan.principal.toString()
              : principal.toString(),
            interestAmount: hasPaymentHistory
              ? loan.interestAmount.toString()
              : interestAmount.toString(),
            issuedAt: hasPaymentHistory
              ? loan.issuedAt.toISOString()
              : issuedAt.toISOString(),
            installments: hasPaymentHistory
              ? loan.installments.map((item) => ({
                  amount: item.amountDue.toString(),
                  dueDate: item.dueDate.toISOString(),
                }))
              : schedule.map((item) => ({
                  amount: item.amount.toString(),
                  dueDate: item.dueDate.toISOString(),
                })),
          },
          userId: ownerId,
        },
      });

      return { id: loanId };
    },
    isSerializationConflict: (error) =>
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2034",
  });
}
