
import { InstallmentStatus, LoanStatus, PaymentStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  getAuthenticatedSessionUserId,
  verifyOwnerInTransaction,
} from "@/lib/owner-authorization";
import {
  runOwnerSerializableTransaction,
} from "@/lib/owner-serializable-runner";

export { PaymentSerializationError } from "@/lib/owner-serializable-runner";

export class PaymentBusinessRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PaymentBusinessRuleError";
  }
}

async function withOwnerSerializableTransaction<T>(
  operation: (tx: Prisma.TransactionClient, ownerId: string) => Promise<T>
): Promise<T> {
  const sessionUserId = await getAuthenticatedSessionUserId();

  return runOwnerSerializableTransaction<Prisma.TransactionClient, T>({
    sessionUserId,
    transaction: (callback) =>
      prisma.$transaction(callback, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      }),
    verifyOwner: (tx, userId) => verifyOwnerInTransaction(tx, userId),
    operation,
    isSerializationConflict: (error) =>
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2034",
  });
}

type PaymentInput = {
  reference: string;
  loanId: string;
  amount: string;
  method: string;
  paidAt: Date;
  installmentId?: string;
};

const zero = new Prisma.Decimal(0);

const money = (value: Prisma.Decimal) =>
  value.toDecimalPlaces(2);

// Records payment information for the audit trail.
const serializePayment = (payment: {
  reference: string;
  amount: Prisma.Decimal;
  method: string;
  paidAt: Date;
  status: PaymentStatus;
}) => ({
  reference: payment.reference,
  amount: payment.amount.toFixed(2),
  method: payment.method,
  paidAt: payment.paidAt.toISOString(),
  status: payment.status,
});

// Allocates a payment across outstanding instalments.
async function createAllocations(
  tx: Prisma.TransactionClient,
  loanId: string,
  paymentId: string,
  amount: Prisma.Decimal,
  installmentId?: string
) {
  const installments = await tx.repaymentInstallment.findMany({
    where: {
      loanId,
      balance: { gt: zero },
    },
    orderBy: { sequence: "asc" },
  });

  if (installmentId) {
    const index = installments.findIndex(
      (installment) => installment.id === installmentId
    );

    if (index === -1) {
      throw new PaymentBusinessRuleError(
        "The selected installment does not belong to this loan or is already paid"
      );
    }

    installments.splice(
      0,
      installments.length,
      ...installments.slice(index)
    );
  }

  let remaining = amount;

  const allocations: {
    paymentId: string;
    installmentId: string;
    amount: Prisma.Decimal;
  }[] = [];

  for (const installment of installments) {
    if (remaining.lte(zero)) break;

    const allocation = Prisma.Decimal.min(
      remaining,
      installment.balance
    );

    allocations.push({
      paymentId,
      installmentId: installment.id,
      amount: money(allocation),
    });

    remaining = remaining.minus(allocation);
  }

  if (remaining.gt(zero)) {
    throw new PaymentBusinessRuleError(
      "Payment exceeds the loan's remaining installment balance"
    );
  }

  await tx.paymentAllocation.createMany({
    data: allocations,
  });
}

// Recalculates instalment balances using posted payments only.
async function syncInstallments(
  tx: Prisma.TransactionClient,
  loanId: string
) {
  const installments = await tx.repaymentInstallment.findMany({
    where: { loanId },
    orderBy: { sequence: "asc" },
  });

  const totals = await tx.paymentAllocation.groupBy({
    by: ["installmentId"],
    where: {
      payment: { status: PaymentStatus.POSTED },
      installment: { loanId },
    },
    _sum: { amount: true },
  });

  const paidByInstallment = new Map(
    totals.map((total) => [
      total.installmentId,
      money(total._sum.amount ?? zero),
    ])
  );

  await Promise.all(
    installments.map((installment) => {
      const amountPaid =
        paidByInstallment.get(installment.id) ?? zero;

      const balance = money(
        Prisma.Decimal.max(
          zero,
          installment.amountDue.minus(amountPaid)
        )
      );

      return tx.repaymentInstallment.update({
        where: { id: installment.id },
        data: {
          amountPaid: money(amountPaid),
          balance,
          status: amountPaid.greaterThanOrEqualTo(
            installment.amountDue
          )
            ? InstallmentStatus.PAID
            : amountPaid.gt(zero)
              ? InstallmentStatus.PARTIAL
              : InstallmentStatus.PENDING,
        },
      });
    })
  );
}

// Recalculates the loan balance without overwriting protected statuses.
async function reconcileLoan(
  tx: Prisma.TransactionClient,
  loanId: string
) {
  const [loan, payments] = await Promise.all([
    tx.loan.findUniqueOrThrow({
      where: { id: loanId },
    }),
    tx.payment.aggregate({
      where: {
        loanId,
        status: PaymentStatus.POSTED,
      },
      _sum: { amount: true },
    }),
  ]);

  const paid = money(payments._sum.amount ?? zero);

  const outstandingBalance = money(
    Prisma.Decimal.max(
      zero,
      loan.totalDue.minus(paid)
    )
  );

  const protectedStatus =
    loan.status === LoanStatus.DEFAULTED ||
    loan.status === LoanStatus.WRITTEN_OFF;

  await tx.loan.update({
    where: { id: loanId },
    data: {
      outstandingBalance,
      status: protectedStatus
        ? loan.status
        : outstandingBalance.isZero()
          ? LoanStatus.COMPLETED
          : LoanStatus.ACTIVE,
    },
  });
}

// Validates that payment amounts are positive.
function paymentAmount(value: string) {
  const amount = new Prisma.Decimal(value);

  if (amount.lte(zero)) {
    throw new PaymentBusinessRuleError(
      "Payment amount must be positive"
    );
  }

  return money(amount);
}

// Prevents financial transactions on written-off loans.
async function ensureLoanAcceptsPayments(
  tx: Prisma.TransactionClient,
  loanId: string
) {
  const loan = await tx.loan.findUnique({
    where: { id: loanId },
    select: { id: true, status: true },
  });

  if (!loan) {
    throw new PaymentBusinessRuleError("Loan not found");
  }

  if (loan.status === LoanStatus.WRITTEN_OFF) {
    throw new PaymentBusinessRuleError(
      "Payments cannot be recorded or edited on a written-off loan"
    );
  }

  return loan;
}

// Records a new payment.
export async function recordPayment(input: PaymentInput) {
  return withOwnerSerializableTransaction(
    async (tx, ownerId) => {
      const amount = paymentAmount(input.amount);

      await ensureLoanAcceptsPayments(tx, input.loanId);

      const payment = await tx.payment.create({
        data: {
          reference: input.reference,
          loanId: input.loanId,
          amount,
          method: input.method,
          paidAt: input.paidAt,
        },
      });

      await createAllocations(
        tx,
        input.loanId,
        payment.id,
        amount,
        input.installmentId
      );

      await syncInstallments(tx, input.loanId);
      await reconcileLoan(tx, input.loanId);

      await tx.auditLog.create({
        data: {
          entityType: "Payment",
          entityId: payment.id,
          action: "CREATED",
          after: serializePayment(payment),
          userId: ownerId,
        },
      });

      return payment;
    }
  );
}

// Edits an existing posted payment without changing its loan.
export async function editPayment(
  id: string,
  input: PaymentInput
) {
  return withOwnerSerializableTransaction(
    async (tx, ownerId) => {
      const previous = await tx.payment.findUniqueOrThrow({
        where: { id },
      });

      if (previous.status === PaymentStatus.REVERSED) {
        throw new PaymentBusinessRuleError(
          "A reversed payment cannot be edited"
        );
      }

      if (previous.loanId !== input.loanId) {
        throw new PaymentBusinessRuleError(
          "A payment cannot be moved to another loan"
        );
      }

      await ensureLoanAcceptsPayments(tx, previous.loanId);

      const amount = paymentAmount(input.amount);

      await tx.paymentAllocation.deleteMany({
        where: { paymentId: id },
      });

      await syncInstallments(tx, input.loanId);

      const payment = await tx.payment.update({
        where: { id },
        data: {
          reference: input.reference,
          amount,
          method: input.method,
          paidAt: input.paidAt,
        },
      });

      await createAllocations(
        tx,
        input.loanId,
        id,
        amount,
        input.installmentId
      );

      await syncInstallments(tx, input.loanId);
      await reconcileLoan(tx, input.loanId);

      await tx.auditLog.create({
        data: {
          entityType: "Payment",
          entityId: id,
          action: "UPDATED",
          before: serializePayment(previous),
          after: serializePayment(payment),
          userId: ownerId,
        },
      });

      return payment;
    }
  );
}

// Reverses a posted payment while preserving its history.
export async function reversePayment(
  id: string,
  reason: string
) {
  return withOwnerSerializableTransaction(
    async (tx, ownerId) => {
      const cleanReason = reason?.trim();

      if (!cleanReason) {
        throw new PaymentBusinessRuleError(
          "A reversal reason is required"
        );
      }

      const previous = await tx.payment.findUniqueOrThrow({
        where: { id },
      });

      if (previous.status === PaymentStatus.REVERSED) {
        throw new PaymentBusinessRuleError(
          "Payment already reversed"
        );
      }

      const payment = await tx.payment.update({
        where: { id },
        data: {
          status: PaymentStatus.REVERSED,
          reversedAt: new Date(),
          reversalReason: cleanReason,
        },
      });

      await syncInstallments(tx, payment.loanId);
      await reconcileLoan(tx, payment.loanId);

      await tx.auditLog.create({
        data: {
          entityType: "Payment",
          entityId: id,
          action: "REVERSED",
          before: serializePayment(previous),
          after: serializePayment(payment),
          userId: ownerId,
        },
      });

      return payment;
    }
  );
}
