
"use client";

import { useEffect, useMemo, useState } from "react";

type PerformanceRow = {
  id: string;
  code?: string;
  name: string;
  loanCount: number;
  principal: number;
  outstanding: number;
  collections: number;
  paymentCount: number;
};

type ReportsData = {
  period: {
    from: string | null;
    to: string | null;
  };
  totals: {
    loanCount: number;
    activeLoans: number;
    completedLoans: number;
    defaultedLoans: number;
    writtenOffLoans: number;
    principal: number;
    interest: number;
    totalDue: number;
    outstanding: number;
    collections: number;
    paymentCount: number;
    overdueAmount: number;
    overdueInstallments: number;
  };
  agents: PerformanceRow[];
  districts: PerformanceRow[];
  paymentMethods: {
    method: string;
    amount: number;
  }[];
};

const money = (value: number) =>
  Number(value || 0).toLocaleString("en-ZM", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function ReportsManager() {
  const [reports, setReports] = useState<ReportsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  // Load reports using the selected collection date range.
  async function loadReports() {
    setLoading(true);
    setMessage("");

    try {
      const params = new URLSearchParams();

      if (from) params.set("from", from);
      if (to) params.set("to", to);

      const response = await fetch(
        `/api/reports${params.toString() ? `?${params}` : ""}`
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to load reports.");
      }

      setReports(data.reports);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to load reports."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadReports();
  }, []);

  // Prepare an Excel-compatible CSV containing the main report totals.
  function exportReport() {
    if (!reports) return;

    const rows = [
      ["WHENCE LOAN MANAGEMENT SYSTEM - REPORT"],
      ["Start Date", from || "All dates"],
      ["End Date", to || "All dates"],
      [],
      ["Portfolio Summary", "Value"],
      ["Total Loans", reports.totals.loanCount],
      ["Active Loans", reports.totals.activeLoans],
      ["Completed Loans", reports.totals.completedLoans],
      ["Defaulted Loans", reports.totals.defaultedLoans],
      ["Written Off Loans", reports.totals.writtenOffLoans],
      ["Principal", reports.totals.principal],
      ["Interest", reports.totals.interest],
      ["Total Due", reports.totals.totalDue],
      ["Outstanding", reports.totals.outstanding],
      ["Collections", reports.totals.collections],
      ["Overdue Amount", reports.totals.overdueAmount],
      ["Overdue Instalments", reports.totals.overdueInstallments],
      [],
      ["Agent Performance"],
      ["Agent", "Loans", "Principal", "Outstanding", "Collections", "Payments"],
      ...reports.agents.map((agent) => [
        agent.name,
        agent.loanCount,
        agent.principal,
        agent.outstanding,
        agent.collections,
        agent.paymentCount,
      ]),
      [],
      ["District Performance"],
      ["District", "Loans", "Principal", "Outstanding", "Collections", "Payments"],
      ...reports.districts.map((district) => [
        district.name,
        district.loanCount,
        district.principal,
        district.outstanding,
        district.collections,
        district.paymentCount,
      ]),
      [],
      ["Payment Methods"],
      ["Method", "Collections"],
      ...reports.paymentMethods.map((item) => [item.method, item.amount]),
    ];

    // Escape CSV values so commas and quotation marks remain valid.
    const csv = rows
      .map((row) =>
        row
          .map((value) => {
            const text = String(value ?? "");
            return `"${text.replace(/"/g, '""')}"`;
          })
          .join(",")
      )
      .join("\r\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "whence-reports.csv";
    link.click();

    URL.revokeObjectURL(url);
  }

  const totals = reports?.totals;

  const cards = useMemo(
    () =>
      totals
        ? [
            { label: "Total Loans", value: totals.loanCount.toLocaleString() },
            { label: "Active Loans", value: totals.activeLoans.toLocaleString() },
            { label: "Principal Issued", value: `ZMW ${money(totals.principal)}` },
            { label: "Agreed Interest", value: `ZMW ${money(totals.interest)}` },
            { label: "Total Due", value: `ZMW ${money(totals.totalDue)}` },
            { label: "Collections", value: `ZMW ${money(totals.collections)}` },
            { label: "Outstanding", value: `ZMW ${money(totals.outstanding)}` },
            { label: "Overdue", value: `ZMW ${money(totals.overdueAmount)}` },
          ]
        : [],
    [totals]
  );

  return (
    <section className="page-content reports-page">
      <div className="section-heading">
        <div>
          <h1>Reports</h1>
          <p>Financial performance and loan portfolio overview.</p>
        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={exportReport}
          disabled={!reports || loading}
        >
          Export CSV
        </button>
      </div>

      <div className="content-card">
        <h2>Collection Period</h2>

        <div className="form-grid">
          <label>
            From
            <input
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </label>

          <label>
            To
            <input
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </label>

          <div className="form-actions">
            <button
              type="button"
              className="primary-button"
              onClick={() => void loadReports()}
              disabled={loading}
            >
              Apply Filters
            </button>

            <button
              type="button"
              className="secondary-button"
              onClick={() => {
                setFrom("");
                setTo("");
                setLoading(true);
                setMessage("");
                void fetch("/api/reports")
                  .then(async (response) => {
                    const data = await response.json();
                    if (!response.ok) {
                      throw new Error(data.error || "Unable to load reports.");
                    }
                    setReports(data.reports);
                  })
                  .catch((error) =>
                    setMessage(
                      error instanceof Error
                        ? error.message
                        : "Unable to load reports."
                    )
                  )
                  .finally(() => setLoading(false));
              }}
              disabled={loading}
            >
              Clear Filters
            </button>
          </div>
        </div>

        <p>
          Date filters apply to collections. Portfolio figures show all
          registered loans.
        </p>
      </div>

      {message && <p className="form-message">{message}</p>}

      {loading ? (
        <div className="content-card">
          <p>Generating reports...</p>
        </div>
      ) : reports ? (
        <>
          <div className="dashboard-grid">
            {cards.map((card) => (
              <div className="content-card" key={card.label}>
                <p>{card.label}</p>
                <h2>{card.value}</h2>
              </div>
            ))}
          </div>

          <div className="content-card">
            <h2>Loan Status Summary</h2>
            <div className="dashboard-grid">
              <div>
                <p>Completed</p>
                <h2>{totals?.completedLoans}</h2>
              </div>
              <div>
                <p>Defaulted</p>
                <h2>{totals?.defaultedLoans}</h2>
              </div>
              <div>
                <p>Written Off</p>
                <h2>{totals?.writtenOffLoans}</h2>
              </div>
              <div>
                <p>Overdue Instalments</p>
                <h2>{totals?.overdueInstallments}</h2>
              </div>
            </div>
          </div>

          <div className="content-card">
            <h2>Loan Agent Performance</h2>
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Agent</th>
                    <th>Loans</th>
                    <th>Principal</th>
                    <th>Outstanding</th>
                    <th>Collections</th>
                    <th>Payments</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.agents.map((agent) => (
                    <tr key={agent.id}>
                      <td>{agent.name}</td>
                      <td>{agent.loanCount}</td>
                      <td>{money(agent.principal)}</td>
                      <td>{money(agent.outstanding)}</td>
                      <td>{money(agent.collections)}</td>
                      <td>{agent.paymentCount}</td>
                    </tr>
                  ))}
                  {reports.agents.length === 0 && (
                    <tr><td colSpan={6}>No agent data available.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="content-card">
            <h2>District Performance</h2>
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>District</th>
                    <th>Loans</th>
                    <th>Principal</th>
                    <th>Outstanding</th>
                    <th>Collections</th>
                    <th>Payments</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.districts.map((district) => (
                    <tr key={district.id}>
                      <td>{district.name}</td>
                      <td>{district.loanCount}</td>
                      <td>{money(district.principal)}</td>
                      <td>{money(district.outstanding)}</td>
                      <td>{money(district.collections)}</td>
                      <td>{district.paymentCount}</td>
                    </tr>
                  ))}
                  {reports.districts.length === 0 && (
                    <tr><td colSpan={6}>No district data available.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="content-card">
            <h2>Collections by Payment Method</h2>
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Payment Method</th>
                    <th>Amount Collected</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.paymentMethods.map((item) => (
                    <tr key={item.method}>
                      <td>{item.method}</td>
                      <td>{money(item.amount)}</td>
                    </tr>
                  ))}
                  {reports.paymentMethods.length === 0 && (
                    <tr><td colSpan={2}>No collections in this period.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="content-card">
          <p>No report data is available.</p>
        </div>
      )}
    </section>
  );
}
