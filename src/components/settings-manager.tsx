
"use client";

import { useEffect, useState } from "react";

type CompanySettings = {
  companyName: string;
  currency: string;
  notificationHour: number;
};

const defaultSettings: CompanySettings = {
  companyName: "WHENCE",
  currency: "ZMW",
  notificationHour: 8,
};

export default function SettingsManager() {
  const [settings, setSettings] = useState<CompanySettings>(defaultSettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // Load the saved company preferences when the page opens.
  useEffect(() => {
    async function loadSettings() {
      try {
        const response = await fetch("/api/settings");
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Unable to load settings.");
        }

        setSettings(data.settings);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Unable to load settings."
        );
      } finally {
        setLoading(false);
      }
    }

    loadSettings();
  }, []);

  // Update one setting while preserving the other values.
  function updateSetting(
    field: keyof CompanySettings,
    value: string | number
  ) {
    setSettings((current) => ({
      ...current,
      [field]: value,
    }));

    setMessage("");
    setError("");
  }

  // Save the company preferences through the protected API.
  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to save settings.");
      }

      setSettings(data.settings);
      setMessage("Company settings saved successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save settings."
      );
    } finally {
      setSaving(false);
    }
  }

  // Display a loading message while retrieving saved preferences.
  if (loading) {
    return <section className="settings-page">Loading settings...</section>;
  }

  return (
    <section className="settings-page">
      <div className="settings-heading">
        <div>
          <h1>System Settings</h1>
          <p>Manage your company profile and system preferences.</p>
        </div>
      </div>

      <form className="settings-form" onSubmit={handleSave}>
        <div className="settings-section">
          <h2>Company Profile</h2>
          <p>Configure the business identity displayed in WHENCE.</p>

          <label htmlFor="companyName">Company Name</label>
          <input
            id="companyName"
            type="text"
            value={settings.companyName}
            onChange={(event) =>
              updateSetting("companyName", event.target.value)
            }
            minLength={2}
            maxLength={100}
            required
          />
        </div>

        <div className="settings-section">
          <h2>Financial Preferences</h2>
          <p>Select the currency used for your business records.</p>

          <label htmlFor="currency">System Currency</label>
          <select
            id="currency"
            value={settings.currency}
            onChange={(event) =>
              updateSetting("currency", event.target.value)
            }
          >
            <option value="ZMW">ZMW - Zambian Kwacha</option>
            <option value="USD">USD - US Dollar</option>
            <option value="ZAR">ZAR - South African Rand</option>
            <option value="GBP">GBP - British Pound</option>
            <option value="EUR">EUR - Euro</option>
          </select>

          <small>
            Changing this preference does not convert existing loan or payment
            amounts.
          </small>
        </div>

        <div className="settings-section">
          <h2>Notification Preferences</h2>
          <p>Set the default hour for scheduled notifications.</p>

          <label htmlFor="notificationHour">Notification Hour</label>
          <select
            id="notificationHour"
            value={settings.notificationHour}
            onChange={(event) =>
              updateSetting("notificationHour", Number(event.target.value))
            }
          >
            {Array.from({ length: 24 }, (_, hour) => (
              <option key={hour} value={hour}>
                {String(hour).padStart(2, "0")}:00
              </option>
            ))}
          </select>
        </div>

        {error && <p className="settings-error">{error}</p>}
        {message && <p className="settings-success">{message}</p>}

        <div className="settings-actions">
          <button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save Settings"}
          </button>
        </div>
      </form>
    </section>
  );
}
