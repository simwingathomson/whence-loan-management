
import Link from "next/link";
import type { ReactNode } from "react";
import LogoutButton from "@/app/logout-button";
import DashboardClientTools from "./dashboard-client-tools";
import { isStagingDeployment } from "@/lib/deployment-environment";

const menu = [
  ["Overview", "/", "overview"],
  ["Clients", "/clients", "clients"],
  ["Loans", "/loans", "loans"],
  ["Payments", "/payments", "payments"],
  ["Repayments", "/repayments", "repayments"],
  ["Reports", "/reports", "reports"],
  ["Notifications", "/notifications", "notifications"],
  ["Loan Agents", "/agents", "agents"],
  ["Districts", "/districts", "districts"],
  ["Settings", "/settings", "settings"],
  ["Help & Support", "#", ""],
] as const;

export default function DashboardShell({
  children,
  ownerName,
  activePage = "overview",
}: {
  children: ReactNode;
  ownerName: string;
  activePage?: string;
}) {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-mark">
          <span>W</span>
          <div>
            <strong>WHENCE</strong>
            <small>Financial clarity, made simple.</small>
          </div>
        </div>

        <nav aria-label="Main navigation">
          {menu.map(([label, href, page]) =>
            page ? (
              <Link
                className={`nav-item ${activePage === page ? "active" : ""}`}
                href={href}
                key={label}
              >
                <span className="nav-icon">{label.slice(0, 1)}</span>
                {label}
              </Link>
            ) : (
              <span className="nav-item coming" key={label} title="Coming Soon">
                <span className="nav-icon">{label.slice(0, 1)}</span>
                {label}
                <em>Soon</em>
              </span>
            )
          )}
        </nav>

        <div className="sidebar-footer">
  {!isStagingDeployment() && (
    <>
      <span>Signed in as {ownerName}</span>
      <LogoutButton />
    </>
  )}
  {isStagingDeployment() && <span>Staging Environment</span>}
</div>
      </aside>

      <main className="dashboard-main">
        <DashboardClientTools />
        {children}
      </main>
    </div>
  );
}
