
"use client";

import { useEffect, useMemo, useState } from "react";

type Installment = {
  id: string;
  sequence: number;
  dueDate: string;
  amountDue: string | number;
  amountPaid: string | number;
  balance: string | number;
  status: string;
};

type Loan = {
  id: string;
  loanNumber: string;
  status: string;
  client: {
    clientNumber: string;
    firstName: string;
    lastName: string;
  };
  installments: Installment[];
};

type Repayment = Installment & {
  loanId: string;
  loanNumber: string;
  borrower: string;
  clientNumber: string;
};

type Status = "PAID" | "PARTIAL" | "OVERDUE" | "PENDING";

const money = (value: string | number) =>
  Number(value || 0).toLocaleString("en-ZM", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

// Uses the local calendar date for overdue comparisons.
function localDate(value: string | Date) {
  const date = new Date(value);

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

// Determines the current repayment status from its balance and due date.
function getStatus(item: Installment): Status {
  const balance = Number(item.balance);
  const amountPaid = Number(item.amountPaid);

  if (balance <= 0 || item.status === "PAID") return "PAID";
  if (amountPaid > 0) return "PARTIAL";
  if (localDate(item.dueDate) < localDate(new Date())) return "OVERDUE";

  return "PENDING";
}

function statusLabel(status: Status) {
  return {
    PAID: "Paid",
    PARTIAL: "Partially Paid",
    OVERDUE: "Overdue",
    PENDING: "Pending",
  }[status];
}

export default function RepaymentsManager() {
  const [loans, setLoans] = useState<Loan[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [dueFilter, setDueFilter] = useState("ALL");

  async function loadRepayments() {
    setLoading(true);
    setMessage("");

    try {
      const response = await fetch("/api/loans");
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to load repayment schedules.");
      }

      setLoans(data.loans || []);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to load repayment schedules."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadRepayments();
  }, []);

  // Converts the loan schedules into individual instalment records.
  const repayments = useMemo<Repayment[]>(() => {
    return loans.flatMap((loan) =>
      loan.installments.map((item) => ({
        ...item,
        loanId: loan.id,
        loanNumber: loan.loanNumber,
        borrower: `${loan.client.firstName} ${loan.client.lastName}`,
        clientNumber: loan.client.clientNumber,
      }))
    );
  }, [loans]);

  const summary = useMemo(() => {
    return repayments.reduce(
      (totals, item) => {
        const status = getStatus(item);

        totals.scheduled += Number(item.amountDue);
        totals.collected += Number(item.amountPaid);
        totals.outstanding += Number(item.balance);

        if (status === "OVERDUE") {
          totals.overdue += Number(item.balance);
          totals.overdueCount += 1;
        }

        if (status === "PAID") totals.paidCount += 1;
        if (status === "PARTIAL") totals.partialCount += 1;
        if (status === "PENDING") totals.pendingCount += 1;

        return totals;
      },
      {
        scheduled: 0,
        collected: 0,
        outstanding: 0,
        overdue: 0,
        overdueCount: 0,
        paidCount: 0,
        partialCount: 0,
        pendingCount: 0,
      }
    );
  }, [repayments]);

  const filteredRepayments = useMemo(() => {
    const term = search.toLowerCase();
    const today = localDate(new Date());

    return repayments
      .filter((item) => {
        const status = getStatus(item);

        const matchesSearch = [
          item.loanNumber,
          item.borrower,
          item.clientNumber,
          String(item.sequence),
        ].some((value) => value.toLowerCase().includes(term));

        const matchesStatus =
          statusFilter === "ALL" || status === statusFilter;

        const dueDate = localDate(item.dueDate);

        const matchesDue =
          dueFilter === "ALL" ||
          (dueFilter === "OVERDUE" &&
            dueDate < today &&
            status !== "PAID") ||
          (dueFilter === "UPCOMING" &&
            dueDate >= today &&
            status !== "PAID");

        return matchesSearch && matchesStatus && matchesDue;
      })
      .sort(
        (a, b) =>
          new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()
      );
  }, [repayments, search, statusFilter, dueFilter]);

  return (
    <section className="page-content repayments-page">
      <div className="section-heading">
        <div>
          <h1>Repayments</h1>
          <p>Monitor borrower instalments and repayment progress.</p>
        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={() => void loadRepayments()}
          disabled={loading}
        >
          Refresh
        </button>
      </div>

      <div className="dashboard-grid">
        <div className="content-card">
          <p>Total Scheduled</p>
          <h2>ZMW {money(summary.scheduled)}</h2>
          <small>{repayments.length} instalments</small>
        </div>

        <div className="content-card">
          <p>Total Collected</p>
          <h2>ZMW {money(summary.collected)}</h2>
          <small>{summary.paidCount} fully paid instalments</small>
        </div>

        <div className="content-card">
          <p>Outstanding</p>
          <h2>ZMW {money(summary.outstanding)}</h2>
          <small>{summary.partialCount + summary.pendingCount + summary.overdueCount} unpaid instalments</small>
        </div>

        <div className="content-card">
          <p>Overdue</p>
          <h2>ZMW {money(summary.overdue)}</h2>
          <small>{summary.overdueCount} overdue instalments</small>
        </div>
      </div>

      <div className="content-card">
        <div className="section-heading">
          <div>
            <h2>Instalment Monitoring</h2>
            <p>Track scheduled payments for every registered loan.</p>
          </div>
        </div>

        <div className="form-grid">
          <label>
            Search
            <input
              className="search-input"
              placeholder="Borrower, client number or loan..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>

          <label>
            Repayment Status
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="ALL">All statuses</option>
              <option value="PENDING">Pending</option>
              <option value="PARTIAL">Partially Paid</option>
              <option value="PAID">Paid</option>
              <option value="OVERDUE">Overdue</option>
            </select>
          </label>

          <label>
            Due Date
            <select
              value={dueFilter}
              onChange={(event) => setDueFilter(event.target.value)}
            >
              <option value="ALL">All dates</option>
              <option value="OVERDUE">Past due</option>
              <option value="UPCOMING">Today and future</option>
            </select>
          </label>
        </div>

        {message && <p className="form-message">{message}</p>}

        {loading ? (
          <p>Loading repayment schedules...</p>
        ) : filteredRepayments.length === 0 ? (
          <p>No repayment instalments match your search.</p>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Loan Number</th>
                  <th>Borrower</th>
                  <th>Instalment</th>
                  <th>Due Date</th>
                  <th>Amount Due</th>
                  <th>Amount Paid</th>
                  <th>Balance</th>
                  <th>Status</th>
                </tr>
              </thead>

              <tbody>
                {filteredRepayments.map((item) => {
                  const status = getStatus(item);

                  return (
                    <tr key={item.id}>
                      <td>{item.loanNumber}</td>
                      <td>
                        {item.borrower}
                        <br />
                        <small>{item.clientNumber}</small>
                      </td>
                      <td>{item.sequence}</td>
                      <td>{localDate(item.dueDate)}</td>
                      <td>{money(item.amountDue)}</td>
                      <td>{money(item.amountPaid)}</td>
                      <td>{money(item.balance)}</td>
                      <td>
                        <span className={`repayment-status ${status.toLowerCase()}`}>
                          {statusLabel(status)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <p>
          Showing {filteredRepayments.length} of {repayments.length} instalments.
        </p>
      </div>
    </section>
  );
}
