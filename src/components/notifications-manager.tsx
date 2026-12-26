"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type Client = {
  id: string;
  clientNumber: string;
  firstName: string;
  lastName: string;
  phone: string | null;
};

type Notification = {
  id: string;
  clientId: string | null;
  type: string;
  message: string;
  scheduledFor: string;
  sentAt: string | null;
  createdAt: string;
  client: Client | null;
};

type Props = {
  clients: Client[];
};

// Format dates using the Zambia locale.
const dateTime = (value: string) =>
  new Date(value).toLocaleString("en-ZM", {
    dateStyle: "medium",
    timeStyle: "short",
  });

export default function NotificationsManager({ clients }: Props) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");

  const [clientId, setClientId] = useState("");
  const [type, setType] = useState("Repayment Reminder");
  const [message, setMessage] = useState("");
  const [scheduledFor, setScheduledFor] = useState("");

  // Load existing reminders from the protected API.
  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/notifications");
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to load reminders.");
      }

      setNotifications(data.notifications || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load reminders."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  // Calculate reminder totals for the summary cards.
  const summary = useMemo(() => {
    const now = Date.now();

    return {
      total: notifications.length,
      upcoming: notifications.filter(
        (item) => !item.sentAt && new Date(item.scheduledFor).getTime() > now
      ).length,
      due: notifications.filter(
        (item) => !item.sentAt && new Date(item.scheduledFor).getTime() <= now
      ).length,
      recorded: notifications.filter((item) => Boolean(item.sentAt)).length,
    };
  }, [notifications]);

  // Apply search and status filters to the reminder history.
  const filteredNotifications = useMemo(() => {
    const now = Date.now();

    return notifications.filter((item) => {
      const clientName = item.client
        ? `${item.client.firstName} ${item.client.lastName}`
        : "General";

      const searchText = [
        clientName,
        item.message,
        item.type,
        item.client?.clientNumber || "",
      ]
        .join(" ")
        .toLowerCase();

      const matchesSearch = searchText.includes(search.toLowerCase());

      const isUpcoming =
        !item.sentAt && new Date(item.scheduledFor).getTime() > now;

      const isDue =
        !item.sentAt && new Date(item.scheduledFor).getTime() <= now;

      const matchesFilter =
        filter === "ALL" ||
        (filter === "UPCOMING" && isUpcoming) ||
        (filter === "DUE" && isDue) ||
        (filter === "RECORDED" && Boolean(item.sentAt));

      return matchesSearch && matchesFilter;
    });
  }, [notifications, search, filter]);

  // Save a new reminder through the existing API.
  async function scheduleReminder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId,
          type,
          message,
          scheduledFor: new Date(scheduledFor).toISOString(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to schedule reminder.");
      }

      setSuccess("Reminder scheduled successfully.");
      setClientId("");
      setMessage("");
      setScheduledFor("");

      await loadNotifications();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to schedule reminder."
      );
    } finally {
      setSaving(false);
    }
  }

  // Determine the current reminder status without claiming delivery.
  function getStatus(item: Notification) {
    if (item.sentAt) {
      return { label: "Recorded as sent", className: "recorded" };
    }

    if (new Date(item.scheduledFor).getTime() <= Date.now()) {
      return { label: "Due", className: "due" };
    }

    return { label: "Upcoming", className: "upcoming" };
  }

  return (
    <div className="notifications-page">
      <div className="notifications-heading">
        <div>
          <span className="notifications-eyebrow">COMMUNICATION CENTRE</span>
          <h1>Notifications & Reminders</h1>
          <p>
            Schedule and monitor borrower repayment reminders.
          </p>
        </div>

        <button
          type="button"
          className="notifications-refresh"
          onClick={() => void loadNotifications()}
          disabled={loading}
        >
          {loading ? "Refreshing..." : "Refresh Reminders"}
        </button>
      </div>

      {error && (
        <div className="notifications-alert error" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="notifications-alert success" role="status">
          {success}
        </div>
      )}

      <section className="notifications-summary">
        <div className="notifications-summary-card">
          <span>Total Reminders</span>
          <strong>{summary.total}</strong>
        </div>

        <div className="notifications-summary-card upcoming-card">
          <span>Upcoming</span>
          <strong>{summary.upcoming}</strong>
        </div>

        <div className="notifications-summary-card due-card">
          <span>Due for Attention</span>
          <strong>{summary.due}</strong>
        </div>

        <div className="notifications-summary-card recorded-card">
          <span>Recorded as Sent</span>
          <strong>{summary.recorded}</strong>
        </div>
      </section>

      <section className="notifications-panel">
        <div className="notifications-panel-heading">
          <div>
            <h2>Schedule a Reminder</h2>
            <p>Create a repayment or general borrower reminder.</p>
          </div>
        </div>

        <form
          className="notifications-form"
          onSubmit={scheduleReminder}
        >
          <div className="notifications-form-grid">
            <label>
              <span>Borrower</span>
              <select
                required
                value={clientId}
                onChange={(event) => setClientId(event.target.value)}
              >
                <option value="">Select borrower</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.clientNumber} — {client.firstName} {client.lastName}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>Reminder Type</span>
              <select
                value={type}
                onChange={(event) => setType(event.target.value)}
              >
                <option>Repayment Reminder</option>
                <option>Overdue Payment</option>
                <option>Loan Due Notice</option>
                <option>General Notice</option>
              </select>
            </label>

            <label>
              <span>Schedule Date & Time</span>
              <input
                type="datetime-local"
                required
                value={scheduledFor}
                onChange={(event) => setScheduledFor(event.target.value)}
              />
            </label>
          </div>

          <label className="notifications-message-field">
            <span>Reminder Message</span>
            <textarea
              required
              rows={4}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Enter the reminder message..."
            />
          </label>

          {clients.length === 0 && (
            <p className="notifications-warning">
              Register a borrower before scheduling a reminder.
            </p>
          )}

          <div className="notifications-form-actions">
            <button
              type="submit"
              className="notifications-submit"
              disabled={saving || clients.length === 0}
            >
              {saving ? "Scheduling..." : "Schedule Reminder"}
            </button>
          </div>
        </form>
      </section>

      <section className="notifications-panel">
        <div className="notifications-panel-heading history-heading">
          <div>
            <h2>Reminder History</h2>
            <p>Review scheduled reminders and their current status.</p>
          </div>

          <span className="notifications-result-count">
            {filteredNotifications.length} records
          </span>
        </div>

        <div className="notifications-toolbar">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search borrower, reference or message..."
          />

          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            <option value="ALL">All reminders</option>
            <option value="UPCOMING">Upcoming</option>
            <option value="DUE">Due</option>
            <option value="RECORDED">Recorded as sent</option>
          </select>
        </div>

        {loading ? (
          <div className="notifications-empty">
            Loading reminders...
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div className="notifications-empty">
            <strong>No reminders found</strong>
            <p>Try changing your search or filter.</p>
          </div>
        ) : (
          <div className="notifications-table-wrap">
            <table className="notifications-table">
              <thead>
                <tr>
                  <th>Borrower</th>
                  <th>Reminder Type</th>
                  <th>Message</th>
                  <th>Scheduled For</th>
                  <th>Status</th>
                </tr>
              </thead>

              <tbody>
                {filteredNotifications.map((item) => {
                  const status = getStatus(item);

                  return (
                    <tr key={item.id}>
                      <td>
                        <strong>
                          {item.client
                            ? `${item.client.firstName} ${item.client.lastName}`
                            : "General"}
                        </strong>
                        <small>
                          {item.client?.clientNumber || "No borrower reference"}
                        </small>
                      </td>

                      <td>{item.type}</td>

                      <td className="notifications-message-cell">
                        {item.message}
                      </td>

                      <td>{dateTime(item.scheduledFor)}</td>

                      <td>
                        <span
                          className={`notification-status ${status.className}`}
                        >
                          {status.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="notifications-footnote">
        Reminders are currently scheduled and tracked within WHENCE.
        Email, SMS and WhatsApp delivery have not yet been connected.
        A recorded sent status does not independently confirm delivery.
      </p>
    </div>
  );
}