import { notFound, unauthorized, forbidden } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireOwnerAccess } from "@/lib/owner-authorization";
import DashboardShell from "@/components/dashboard-shell";

export const dynamic = "force-dynamic";

function money(value: number | string) {
  return new Intl.NumberFormat("en-ZM", {
    style: "currency",
    currency: "ZMW",
  }).format(Number(value));
}

function date(value: Date) {
  return new Intl.DateTimeFormat("en-ZM", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(value);
}

export default async function ClientProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const access = await requireOwnerAccess();

  if (!access.authorized) {
    if (access.status === 401) unauthorized();
    forbidden();
  }

  const { id } = await params;

  const [owner, client] = await Promise.all([
    prisma.user.findUnique({
      where: { id: access.ownerId },
      select: { name: true, email: true },
    }),
    prisma.client.findUnique({
      where: { id },
      include: {
        district: { select: { name: true } },
        agent: { select: { name: true, code: true } },
        loans: {
          orderBy: { issuedAt: "desc" },
          include: {
            payments: {
              where: { status: "POSTED" },
              orderBy: { paidAt: "desc" },
            },
            installments: {
              orderBy: { sequence: "asc" },
            },
          },
        },
      },
    }),
  ]);

  if (!owner) {
    return <main>Account details unavailable.</main>;
  }

  if (!client) notFound();

  const totalBorrowed = client.loans.reduce(
    (total, loan) => total + Number(loan.principal),
    0
  );

  const totalOutstanding = client.loans.reduce(
    (total, loan) => total + Number(loan.outstandingBalance),
    0
  );

  const totalRepaid = client.loans.reduce(
    (total, loan) =>
      total +
      loan.payments.reduce(
        (sum, payment) => sum + Number(payment.amount),
        0
      ),
    0
  );

  return (
    <DashboardShell
      ownerName={owner.name || owner.email}
      activePage="clients"
    >
      <section className="clients-page">
        <header className="clients-heading">
          <div>
            <h1>{client.firstName} {client.lastName}</h1>
            <p>Client Profile · {client.clientNumber}</p>
          </div>

          <Link href="/clients">Back to Clients</Link>
        </header>

        <div className="clients-toolbar">
          <span>Personal Information</span>
        </div>

        <div className="client-form">
          <p><strong>Client Number:</strong> {client.clientNumber}</p>
          <p><strong>Phone:</strong> {client.phone || "Not provided"}</p>
          <p><strong>NRC:</strong> {client.nationalId || "Not provided"}</p>
          <p><strong>Address:</strong> {client.address || "Not provided"}</p>
          <p><strong>District:</strong> {client.district.name}</p>
          <p>
            <strong>Loan Agent:</strong>{" "}
            {client.agent?.name || client.agentName || "Unassigned"}
          </p>
          <p><strong>Registered:</strong> {date(client.createdAt)}</p>
        </div>

        <div className="clients-toolbar">
          <span>Borrowing Summary</span>
        </div>

        <div className="client-form">
          <p><strong>Total Loans:</strong> {client.loans.length}</p>
          <p><strong>Total Borrowed:</strong> {money(totalBorrowed)}</p>
          <p><strong>Total Repaid:</strong> {money(totalRepaid)}</p>
          <p><strong>Outstanding Balance:</strong> {money(totalOutstanding)}</p>
        </div>

        <div className="clients-toolbar">
          <span>Loan History</span>
        </div>

        <div className="clients-table-wrap">
          <table className="clients-table">
            <thead>
              <tr>
                <th>Loan Number</th>
                <th>Principal</th>
                <th>Total Due</th>
                <th>Outstanding</th>
                <th>Issue Date</th>
                <th>Due Date</th>
                <th>Status</th>
              </tr>
            </thead>

            <tbody>
              {client.loans.map((loan) => (
                <tr key={loan.id}>
                  <td>{loan.loanNumber}</td>
                  <td>{money(Number(loan.principal))}</td>
                  <td>{money(Number(loan.totalDue))}</td>
                  <td>{money(Number(loan.outstandingBalance))}</td>
                  <td>{date(loan.issuedAt)}</td>
                  <td>{date(loan.dueAt)}</td>
                  <td>{loan.status.replace("_", " ")}</td>
                </tr>
              ))}

              {client.loans.length === 0 && (
                <tr>
                  <td colSpan={7}>No loans registered for this client.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {client.loans.map((loan) => (
          <section key={loan.id}>
            <h2>Repayments — {loan.loanNumber}</h2>

            <div className="clients-table-wrap">
              <table className="clients-table">
                <thead>
                  <tr>
                    <th>Reference</th>
                    <th>Date</th>
                    <th>Method</th>
                    <th>Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {loan.payments.map((payment) => (
                    <tr key={payment.id}>
                      <td>{payment.reference}</td>
                      <td>{date(payment.paidAt)}</td>
                      <td>{payment.method}</td>
                      <td>{money(Number(payment.amount))}</td>
                      <td>{payment.status}</td>
                    </tr>
                  ))}

                  {loan.payments.length === 0 && (
                    <tr>
                      <td colSpan={5}>No posted repayments.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </section>
    </DashboardShell>
  );
}