
"use client";

import { useEffect, useMemo, useState } from "react";

type Client = {
  id: string;
  clientNumber: string;
  firstName: string;
  lastName: string;
  districtId: string;
  district: { name: string };
};

type Agent = {
  id: string;
  code: string;
  name: string;
  districtId: string;
  district: { name: string };
};

type Installment = {
  id?: string;
  sequence?: number;
  amount: string;
  dueDate: string;
  amountPaid?: string;
  balance?: string;
  status?: string;
};

type Loan = {
  id: string;
  loanNumber: string;
  clientId: string;
  agentId: string | null;
  principal: string | number;
  interestAmount: string | number;
  totalDue: string | number;
  outstandingBalance: string | number;
  issuedAt: string;
  dueAt: string;
  status: string;
  client: {
    clientNumber: string;
    firstName: string;
    lastName: string;
  };
  agent: { name: string; code: string } | null;
  installments: {
    id: string;
    sequence: number;
    dueDate: string;
    amountDue: string | number;
    amountPaid: string | number;
    balance: string | number;
    status: string;
  }[];
};

type Props = {
  clients: Client[];
  agents: Agent[];
};

const money = (value: string | number) =>
  Number(value || 0).toLocaleString("en-ZM", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const dateValue = (value: string) => value.slice(0, 10);

export default function LoansManager({ clients, agents }: Props) {
  const [loans, setLoans] = useState<Loan[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Loan | null>(null);

  const [clientId, setClientId] = useState("");
  const [agentId, setAgentId] = useState("");
  const [principal, setPrincipal] = useState("");
  const [interestAmount, setInterestAmount] = useState("");
  const [issuedAt, setIssuedAt] = useState("");
  const [repaymentType, setRepaymentType] = useState<"SINGLE" | "MULTIPLE">("SINGLE");
  const [installments, setInstallments] = useState<Installment[]>([
    { amount: "", dueDate: "" },
  ]);

  const selectedClient = clients.find((client) => client.id === clientId);

  const availableAgents = agents.filter(
    (agent) => agent.districtId === selectedClient?.districtId
  );

  const totalDue = Number(principal || 0) + Number(interestAmount || 0);
  const scheduleTotal = installments.reduce(
    (sum, item) => sum + Number(item.amount || 0),
    0
  );

  const hasRepayments = Boolean(
    editing && editing.installments.some(
      (item) => Number(item.amountPaid) > 0
    )
  );

  async function loadLoans() {
    setLoading(true);
    try {
      const response = await fetch("/api/loans");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load loans.");
      setLoans(data.loans || []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to load loans.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadLoans();
  }, []);

  const filteredLoans = useMemo(() => {
    const term = search.toLowerCase();
    return loans.filter((loan) =>
      [
        loan.loanNumber,
        loan.client.clientNumber,
        loan.client.firstName,
        loan.client.lastName,
        loan.agent?.name || "",
      ].some((value) => value.toLowerCase().includes(term))
    );
  }, [loans, search]);

  function resetForm() {
    setEditing(null);
    setClientId("");
    setAgentId("");
    setPrincipal("");
    setInterestAmount("");
    setIssuedAt("");
    setRepaymentType("SINGLE");
    setInstallments([{ amount: "", dueDate: "" }]);
  }

  function startEdit(loan: Loan) {
    setEditing(loan);
    setClientId(loan.clientId);
    setAgentId(loan.agentId || "");
    setPrincipal(String(loan.principal));
    setInterestAmount(String(loan.interestAmount));
    setIssuedAt(dateValue(loan.issuedAt));

    const schedule = loan.installments.map((item) => ({
      id: item.id,
      sequence: item.sequence,
      amount: String(item.amountDue),
      dueDate: dateValue(item.dueDate),
      amountPaid: String(item.amountPaid),
      balance: String(item.balance),
      status: item.status,
    }));

    setInstallments(schedule);
    setRepaymentType(schedule.length === 1 ? "SINGLE" : "MULTIPLE");
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function updateInstallment(index: number, field: "amount" | "dueDate", value: string) {
    setInstallments((current) =>
      current.map((item, i) => i === index ? { ...item, [field]: value } : item)
    );
  }

  function addInstallment() {
    setInstallments((current) => [...current, { amount: "", dueDate: "" }]);
  }

  function removeInstallment(index: number) {
    setInstallments((current) => current.filter((_, i) => i !== index));
  }

  async function saveLoan(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (!clientId || !agentId || !principal || !issuedAt) {
      setMessage("Please complete all required loan details.");
      return;
    }

    if (Number(principal) <= 0 || Number(interestAmount || 0) < 0) {
      setMessage("Principal must be positive and interest cannot be negative.");
      return;
    }

    if (installments.some((item) => !item.amount || !item.dueDate || Number(item.amount) <= 0)) {
      setMessage("Enter a valid amount and due date for every instalment.");
      return;
    }

    if (Math.abs(scheduleTotal - totalDue) > 0.001) {
      setMessage("Instalment amounts must add up exactly to the total loan amount.");
      return;
    }

    if (repaymentType === "SINGLE" && installments.length !== 1) {
      setMessage("A single repayment must have exactly one instalment.");
      return;
    }

    if (repaymentType === "MULTIPLE" && installments.length < 2) {
      setMessage("Multiple repayments require at least two instalments.");
      return;
    }

    const sortedDates = installments.map((item) => item.dueDate);
    if (sortedDates.some((date, index) => index > 0 && date < sortedDates[index - 1])) {
      setMessage("Instalment due dates must be in chronological order.");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        clientId,
        agentId,
        principal,
        interestAmount: interestAmount || "0",
        issuedAt,
        repaymentType,
        installments: installments.map((item) => ({
          amount: item.amount,
          dueDate: item.dueDate,
        })),
      };

      const response = await fetch(
        editing ? `/api/loans/${editing.id}` : "/api/loans",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save loan.");

      setMessage(editing ? "Loan updated successfully." : "Loan registered successfully.");
      resetForm();
      await loadLoans();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to save loan.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="page-content loans-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">CREDIT MANAGEMENT</p>
          <h1>Loan Management</h1>
          <p>Register loans, manage repayment schedules and track balances.</p>
        </div>
      </div>

      <div className="summary-grid">
        <div className="summary-card">
          <span>Total Loans</span>
          <strong>{loans.length}</strong>
        </div>
        <div className="summary-card">
          <span>Active Loans</span>
          <strong>{loans.filter((loan) => loan.status === "ACTIVE").length}</strong>
        </div>
        <div className="summary-card">
          <span>Total Outstanding</span>
          <strong>ZMW {money(loans.reduce((sum, loan) => sum + Number(loan.outstandingBalance), 0))}</strong>
        </div>
      </div>

      <div className="content-card">
        <div className="section-heading">
          <div>
            <h2>{editing ? "Edit Loan" : "Register New Loan"}</h2>
            <p>Every loan must have a borrower and a manually selected loan agent.</p>
          </div>
          {editing && (
            <button type="button" className="secondary-button" onClick={resetForm}>
              Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={saveLoan}>
          <div className="form-grid">
            <label>
              Borrower
              <select
                value={clientId}
                onChange={(event) => {
                  setClientId(event.target.value);
                  setAgentId("");
                }}
                disabled={hasRepayments}
                required
              >
                <option value="">Select borrower</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.clientNumber} - {client.firstName} {client.lastName} ({client.district.name})
                  </option>
                ))}
              </select>
            </label>

            <label>
              Loan Agent
              <select value={agentId} onChange={(event) => setAgentId(event.target.value)} required>
                <option value="">Select loan agent</option>
                {availableAgents.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.code} - {agent.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Principal (ZMW)
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={principal}
                onChange={(event) => setPrincipal(event.target.value)}
                disabled={hasRepayments}
                required
              />
            </label>

            <label>
              Interest Amount (ZMW)
              <input
                type="number"
                min="0"
                step="0.01"
                value={interestAmount}
                onChange={(event) => setInterestAmount(event.target.value)}
                disabled={hasRepayments}
              />
            </label>

            <label>
              Loan Issue Date
              <input
                type="date"
                value={issuedAt}
                onChange={(event) => setIssuedAt(event.target.value)}
                disabled={hasRepayments}
                required
              />
            </label>

            <label>
              Total Amount Due (ZMW)
              <input value={money(totalDue)} readOnly />
            </label>

            <label>
              Repayment Structure
              <select
                value={repaymentType}
                onChange={(event) => {
                  const type = event.target.value as "SINGLE" | "MULTIPLE";
                  setRepaymentType(type);
                  setInstallments(type === "SINGLE" ? [{ amount: "", dueDate: "" }] : [
                    { amount: "", dueDate: "" },
                    { amount: "", dueDate: "" },
                  ]);
                }}
                disabled={hasRepayments}
              >
                <option value="SINGLE">Single Full Repayment</option>
                <option value="MULTIPLE">Multiple Instalments</option>
              </select>
            </label>
          </div>

          <div className="section-heading">
            <div>
              <h3>Repayment Schedule</h3>
              <p>Instalments must total ZMW {money(totalDue)}.</p>
            </div>
            {repaymentType === "MULTIPLE" && !hasRepayments && (
              <button type="button" className="secondary-button" onClick={addInstallment}>
                Add Instalment
              </button>
            )}
          </div>

          {installments.map((item, index) => (
            <div className="form-grid" key={item.id || index}>
              <label>
                Instalment {index + 1} Amount (ZMW)
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={item.amount}
                  onChange={(event) => updateInstallment(index, "amount", event.target.value)}
                  disabled={hasRepayments}
                  required
                />
              </label>
              <label>
                Due Date
                <input
                  type="date"
                  value={item.dueDate}
                  onChange={(event) => updateInstallment(index, "dueDate", event.target.value)}
                  disabled={hasRepayments}
                  required
                />
              </label>
              {repaymentType === "MULTIPLE" && !hasRepayments && (
                <button type="button" className="secondary-button" onClick={() => removeInstallment(index)}>
                  Remove
                </button>
              )}
            </div>
          ))}

          <p>
            Schedule total: <strong>ZMW {money(scheduleTotal)}</strong>
            {" "} / Loan total: <strong>ZMW {money(totalDue)}</strong>
          </p>

          {message && <p className="form-message">{message}</p>}

          <div className="form-actions">
            <button type="submit" className="primary-button" disabled={saving}>
              {saving ? "Saving..." : editing ? "Save Changes" : "Register Loan"}
            </button>
          </div>
        </form>
      </div>

      <div className="content-card">
        <div className="section-heading">
          <div>
            <h2>Registered Loans</h2>
            <p>Search and manage existing loans.</p>
          </div>
          <input
            className="search-input"
            placeholder="Search loan, borrower or agent..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        {loading ? (
          <p>Loading loans...</p>
        ) : filteredLoans.length === 0 ? (
          <p>No loans found.</p>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Loan Number</th>
                  <th>Borrower</th>
                  <th>Agent</th>
                  <th>Principal</th>
                  <th>Interest</th>
                  <th>Total Due</th>
                  <th>Outstanding</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredLoans.map((loan) => (
                  <tr key={loan.id}>
                    <td>{loan.loanNumber}</td>
                    <td>{loan.client.firstName} {loan.client.lastName}</td>
                    <td>{loan.agent?.name || "—"}</td>
                    <td>{money(loan.principal)}</td>
                    <td>{money(loan.interestAmount)}</td>
                    <td>{money(loan.totalDue)}</td>
                    <td>{money(loan.outstandingBalance)}</td>
                    <td>{loan.status}</td>
                    <td>
                      <button type="button" className="secondary-button" onClick={() => startEdit(loan)}>
                        Edit
                      </button>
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
