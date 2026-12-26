
import { prisma } from "@/lib/prisma";

type ReportFilters = {
  from?: string;
  to?: string;
};

const money = (value: unknown) => Number(value || 0);

export async function getReports(filters: ReportFilters = {}) {
  // Build the collection date range without changing loan records.
  const fromDate = filters.from ? new Date(filters.from) : undefined;
  const toDate = filters.to ? new Date(filters.to) : undefined;

  if (
    (fromDate && Number.isNaN(fromDate.getTime())) ||
    (toDate && Number.isNaN(toDate.getTime()))
  ) {
    throw new Error("Invalid report date range.");
  }

  if (fromDate && toDate && fromDate > toDate) {
    throw new Error("The start date cannot be after the end date.");
  }

  // Include the complete final day in the selected reporting period.
  if (toDate) {
    toDate.setHours(23, 59, 59, 999);
  }

  const paymentDateFilter = {
    ...(fromDate ? { gte: fromDate } : {}),
    ...(toDate ? { lte: toDate } : {}),
  };

  // Fetch loans and only posted payments within the selected date range.
  const loans = await prisma.loan.findMany({
    include: {
      client: {
        select: {
          district: {
            select: { id: true, name: true },
          },
        },
      },
      agent: {
        select: {
          id: true,
          code: true,
          name: true,
        },
      },
      installments: {
        select: {
          dueDate: true,
          balance: true,
        },
      },
      payments: {
        where: {
          status: "POSTED",
          ...(fromDate || toDate ? { paidAt: paymentDateFilter } : {}),
        },
        select: {
          amount: true,
          method: true,
        },
      },
    },
  });

  const today = new Date();

  const totals = {
    loanCount: loans.length,
    activeLoans: 0,
    completedLoans: 0,
    defaultedLoans: 0,
    writtenOffLoans: 0,
    principal: 0,
    interest: 0,
    totalDue: 0,
    outstanding: 0,
    collections: 0,
    paymentCount: 0,
    overdueAmount: 0,
    overdueInstallments: 0,
  };

  const agents = new Map<string, {
    id: string;
    code: string;
    name: string;
    loanCount: number;
    principal: number;
    outstanding: number;
    collections: number;
    paymentCount: number;
  }>();

  const districts = new Map<string, {
    id: string;
    name: string;
    loanCount: number;
    principal: number;
    outstanding: number;
    collections: number;
    paymentCount: number;
  }>();

  const paymentMethods = new Map<string, number>();

  for (const loan of loans) {
    const principal = money(loan.principal);
    const interest = money(loan.interestAmount);
    const totalDue = money(loan.totalDue);
    const outstanding = money(loan.outstandingBalance);

    totals.principal += principal;
    totals.interest += interest;
    totals.totalDue += totalDue;
    totals.outstanding += outstanding;

    // Count loans by their existing status; do not recalculate it.
    if (loan.status === "ACTIVE") totals.activeLoans++;
    if (loan.status === "COMPLETED") totals.completedLoans++;
    if (loan.status === "DEFAULTED") totals.defaultedLoans++;
    if (loan.status === "WRITTEN_OFF") totals.writtenOffLoans++;

    // Calculate overdue balances from unpaid instalments.
    for (const installment of loan.installments) {
      if (
        installment.dueDate < today &&
        money(installment.balance) > 0
      ) {
        totals.overdueAmount += money(installment.balance);
        totals.overdueInstallments++;
      }
    }

    const loanCollections = loan.payments.reduce(
      (sum, payment) => sum + money(payment.amount),
      0
    );

    totals.collections += loanCollections;
    totals.paymentCount += loan.payments.length;

    for (const payment of loan.payments) {
      const method = payment.method || "Other";
      paymentMethods.set(
        method,
        (paymentMethods.get(method) || 0) + money(payment.amount)
      );
    }

    // Attribute loan performance to the agent assigned to that loan.
    const agentId = loan.agent?.id || "unassigned";
    const agent = agents.get(agentId) || {
      id: agentId,
      code: loan.agent?.code || "",
      name: loan.agent?.name || "Unassigned",
      loanCount: 0,
      principal: 0,
      outstanding: 0,
      collections: 0,
      paymentCount: 0,
    };

    agent.loanCount++;
    agent.principal += principal;
    agent.outstanding += outstanding;
    agent.collections += loanCollections;
    agent.paymentCount += loan.payments.length;
    agents.set(agentId, agent);

    // Attribute district performance to the borrower's registered district.
    const districtId = loan.client.district.id;
    const district = districts.get(districtId) || {
      id: districtId,
      name: loan.client.district.name,
      loanCount: 0,
      principal: 0,
      outstanding: 0,
      collections: 0,
      paymentCount: 0,
    };

    district.loanCount++;
    district.principal += principal;
    district.outstanding += outstanding;
    district.collections += loanCollections;
    district.paymentCount += loan.payments.length;
    districts.set(districtId, district);
  }

  // Return plain numbers and arrays suitable for the reporting API.
  return {
    period: {
      from: fromDate?.toISOString() || null,
      to: toDate?.toISOString() || null,
    },
    totals,
    agents: Array.from(agents.values()).sort(
      (a, b) => b.collections - a.collections
    ),
    districts: Array.from(districts.values()).sort(
      (a, b) => b.collections - a.collections
    ),
    paymentMethods: Array.from(paymentMethods.entries()).map(
      ([method, amount]) => ({ method, amount })
    ),
  };
}
