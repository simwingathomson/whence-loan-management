
"use client";

import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";

type Loan = {
  id: string;
  loanNumber: string;
  outstandingBalance: string | number;
  totalDue: string | number;
  status: string;
  client: {
    clientNumber: string;
    firstName: string;
    lastName: string;
  };
  installments: {
    id: string;
    sequence: number;
    dueDate: string;
    balance: string | number;
    status: string;
  }[];
};

type Payment = {
  id: string;
  reference: string;
  amount: string | number;
  paidAt: string;
  method: string;
  status: string;
  reversedAt: string | null;
  reversalReason: string | null;
  loan: {
    id: string;
    loanNumber: string;
    client: {
      firstName: string;
      lastName: string;
      clientNumber: string;
    };
  };
  allocations: {
    amount: string | number;
    installment: {
      id: string;
      sequence: number;
      dueDate: string;
    };
  }[];
};

const money = (value: string | number) =>
  Number(value || 0).toLocaleString("en-ZM", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const dateValue = (value: string) => {
  const date = new Date(value);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
};

const today = () => dateValue(new Date().toISOString());

export default function PaymentsManager() {
  const [loans, setLoans] = useState<Loan[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");

  const [editing, setEditing] = useState<Payment | null>(null);
  const [reversing, setReversing] = useState<Payment | null>(null);
  const [reversalReason, setReversalReason] = useState("");

  const [reference, setReference] = useState("");
  const [loanId, setLoanId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("Cash");
  const [paidAt, setPaidAt] = useState(today());
  const [installmentId, setInstallmentId] = useState("");

  const selectedLoan = loans.find((loan) => loan.id === loanId);

  const availableInstallments = selectedLoan?.installments.filter(
    (item) => Number(item.balance) > 0 || editing?.allocations.some(
      (allocation) => allocation.installment.id === item.id
    )
  ) || [];

  async function loadData() {
    setLoading(true);

    try {
      const [loanResponse, paymentResponse] = await Promise.all([
        fetch("/api/loans"),
        fetch("/api/payments"),
      ]);

      const loanData = await loanResponse.json();
      const paymentData = await paymentResponse.json();

      if (!loanResponse.ok) {
        throw new Error(loanData.error || "Unable to load loans.");
      }

      if (!paymentResponse.ok) {
        throw new Error(paymentData.error || "Unable to load payments.");
      }

      setLoans(loanData.loans || []);
      setPayments(paymentData.payments || []);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to load payment data."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  const filteredPayments = useMemo(() => {
    const term = search.toLowerCase();

    return payments.filter((payment) =>
      [
        payment.reference,
        payment.loan.loanNumber,
        payment.loan.client.clientNumber,
        payment.loan.client.firstName,
        payment.loan.client.lastName,
        payment.method,
        payment.status,
      ].some((value) => value.toLowerCase().includes(term))
    );
  }, [payments, search]);

  const postedTotal = payments
    .filter((payment) => payment.status === "POSTED")
    .reduce((sum, payment) => sum + Number(payment.amount), 0);

  const reversedCount = payments.filter(
    (payment) => payment.status === "REVERSED"
  ).length;

  const todayTotal = payments
    .filter(
      (payment) =>
        payment.status === "POSTED" &&
        dateValue(payment.paidAt) === today()
    )
    .reduce((sum, payment) => sum + Number(payment.amount), 0);

  function resetForm() {
    setEditing(null);
    setReference("");
    setLoanId("");
    setAmount("");
    setMethod("Cash");
    setPaidAt(today());
    setInstallmentId("");
    setMessage("");
  }

  function startEdit(payment: Payment) {
    setEditing(payment);
    setReversing(null);
    setReference(payment.reference);
    setLoanId(payment.loan.id);
    setAmount(String(payment.amount));
    setMethod(payment.method);
    setPaidAt(dateValue(payment.paidAt));
    setInstallmentId(payment.allocations[0]?.installment.id || "");
    setMessage("");

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");

    try {
      const payload = {
        reference: reference.trim(),
        loanId,
        amount,
        method,
        paidAt: new Date(`${paidAt}T12:00:00`).toISOString(),
        ...(installmentId ? { installmentId } : {}),
      };

      const response = await fetch(
        editing ? `/api/payments/${editing.id}` : "/api/payments",
        {
          method: editing ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to save payment.");
      }

      setMessage(editing ? "Payment updated successfully." : "Payment recorded successfully.");
      resetForm();
      await loadData();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to save payment."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleReverse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!reversing) return;

    setSaving(true);
    setMessage("");

    try {
      const response = await fetch(
        `/api/payments/${reversing.id}/reverse`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: reversalReason }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to reverse payment.");
      }

      setMessage("Payment reversed successfully.");
      setReversing(null);
      setReversalReason("");
      await loadData();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to reverse payment."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="page-content payments-page">
      <div className="section-heading">
        <div>
          <h1>Payments</h1>
          <p>Record, track, edit and reverse borrower payments.</p>
        </div>
      </div>

      <div className="dashboard-grid">
        <div className="content-card">
          <p>Total Posted Payments</p>
          <h2>ZMW {money(postedTotal)}</h2>
        </div>

        <div className="content-card">
          <p>Payments Received Today</p>
          <h2>ZMW {money(todayTotal)}</h2>
        </div>

        <div className="content-card">
          <p>Reversed Payments</p>
          <h2>{reversedCount}</h2>
        </div>
      </div>

      <div className="content-card">
        <div className="section-heading">
          <div>
            <h2>{editing ? "Edit Payment" : "Record New Payment"}</h2>
            <p>
              {editing
                ? "Update the details of this posted payment."
                : "Select an existing loan to record a repayment."}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <label>
              Payment Reference
              <input
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                placeholder="Enter receipt or transaction reference"
                required
              />
            </label>

            <label>
              Loan
              <select
                value={loanId}
                onChange={(event) => {
                  setLoanId(event.target.value);
                  setInstallmentId("");
                }}
                disabled={Boolean(editing)}
                required
              >
                <option value="">Select loan</option>
                {loans.map((loan) => (
                  <option key={loan.id} value={loan.id}>
                    {loan.loanNumber} - {loan.client.firstName} {loan.client.lastName}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Payment Amount (ZMW)
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                required
              />
            </label>

            <label>
              Payment Method
              <select
                value={method}
                onChange={(event) => setMethod(event.target.value)}
                required
              >
                <option value="Cash">Cash</option>
                <option value="Mobile Money">Mobile Money</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Other">Other</option>
              </select>
            </label>

            <label>
              Payment Date
              <input
                type="date"
                value={paidAt}
                onChange={(event) => setPaidAt(event.target.value)}
                required
              />
            </label>

            <label>
              Instalment Allocation
              <select
                value={installmentId}
                onChange={(event) => setInstallmentId(event.target.value)}
              >
                <option value="">Automatic allocation</option>
                {availableInstallments.map((item) => (
                  <option key={item.id} value={item.id}>
                    Instalment {item.sequence} - Balance ZMW {money(item.balance)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {selectedLoan && (
            <div className="content-card">
              <h3>Selected Loan Details</h3>
              <p>
                Borrower: {selectedLoan.client.firstName} {selectedLoan.client.lastName}
              </p>
              <p>Loan Number: {selectedLoan.loanNumber}</p>
              <p>
                Outstanding Balance: <strong>ZMW {money(selectedLoan.outstandingBalance)}</strong>
              </p>
              <p>Loan Status: {selectedLoan.status}</p>
            </div>
          )}

          {message && <p className="form-message">{message}</p>}

          <div className="form-actions">
            <button
              type="submit"
              className="primary-button"
              disabled={saving}
            >
              {saving
                ? "Saving..."
                : editing
                  ? "Save Payment Changes"
                  : "Record Payment"}
            </button>

            {editing && (
              <button
                type="button"
                className="secondary-button"
                onClick={resetForm}
              >
                Cancel Editing
              </button>
            )}
          </div>
        </form>
      </div>

      {reversing && (
        <div className="content-card">
          <h2>Reverse Payment: {reversing.reference}</h2>
          <p>
            This will reverse the payment and update the loan repayment balances.
            The original payment record will be preserved.
          </p>

          <form onSubmit={handleReverse}>
            <label>
              Reason for Reversal
              <textarea
                value={reversalReason}
                onChange={(event) => setReversalReason(event.target.value)}
                minLength={5}
                required
                placeholder="Explain why this payment is being reversed."
              />
            </label>

            <div className="form-actions">
              <button
                type="submit"
                className="primary-button"
                disabled={saving || reversalReason.trim().length < 5}
              >
                {saving ? "Processing..." : "Confirm Reversal"}
              </button>

              <button
                type="button"
                className="secondary-button"
                onClick={() => {
                  setReversing(null);
                  setReversalReason("");
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="content-card">
        <div className="section-heading">
          <div>
            <h2>Payment History</h2>
            <p>All recorded and reversed payments.</p>
          </div>

          <input
            className="search-input"
            placeholder="Search reference, borrower or loan..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        {loading ? (
          <p>Loading payments...</p>
        ) : filteredPayments.length === 0 ? (
          <p>No payments found.</p>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Loan</th>
                  <th>Borrower</th>
                  <th>Amount (ZMW)</th>
                  <th>Method</th>
                  <th>Date</th>
                  <th>Allocation</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredPayments.map((payment) => (
                  <tr key={payment.id}>
                    <td>{payment.reference}</td>
                    <td>{payment.loan.loanNumber}</td>
                    <td>
                      {payment.loan.client.firstName} {payment.loan.client.lastName}
                    </td>
                    <td>{money(payment.amount)}</td>
                    <td>{payment.method}</td>
                    <td>{dateValue(payment.paidAt)}</td>
                    <td>
                      {payment.allocations.map((allocation) => (
                        <div key={allocation.installment.id}>
                          Instalment {allocation.installment.sequence}:{" "}
                          {money(allocation.amount)}
                        </div>
                      ))}
                    </td>
                    <td>{payment.status}</td>
                    <td>
                      {payment.status === "POSTED" && (
                        <div className="form-actions">
                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => startEdit(payment)}
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => {
                              setReversing(payment);
                              setEditing(null);
                              setMessage("");
                              window.scrollTo({ top: 0, behavior: "smooth" });
                            }}
                          >
                            Reverse
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
