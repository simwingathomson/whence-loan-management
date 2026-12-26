
"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";

type District = { id: string; name: string };
type Agent = { id: string; name: string; code: string; districtId: string };

type Client = {
  id: string;
  clientNumber: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  nationalId: string | null;
  address: string | null;
  districtId: string;
  agentId: string | null;
  district: { name: string };
  agent: { name: string; code: string } | null;
  agentName: string | null;
};

export default function ClientsManager({
  districts,
  agents,
}: {
  districts: District[];
  agents: Agent[];
}) {
  const [clients, setClients] = useState<Client[]>([]);
  const [search, setSearch] = useState("");
  const [districtFilter, setDistrictFilter] = useState("");
  const [agentFilter, setAgentFilter] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [districtId, setDistrictId] = useState("");
  const [agentSearch, setAgentSearch] = useState("");
  const [selectedAgentId, setSelectedAgentId] = useState("");

  async function loadClients() {
    setLoading(true);

    try {
      const response = await fetch("/api/clients");
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to load clients.");
      }

      setClients(data.clients);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load clients.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadClients();
  }, []);

  const availableAgents = agents.filter(
    (agent) => agent.districtId === districtId
  );

  // Calculate the client totals displayed in the summary cards.
  const assignedCount = clients.filter(
    (client) => client.agent?.name || client.agentName
  ).length;

  const unassignedCount = clients.length - assignedCount;

  const filteredClients = useMemo(() => {
    const term = search.toLowerCase();

    return clients.filter((client) => {
      const matchesSearch = [
        client.clientNumber,
        client.firstName,
        client.lastName,
        client.phone,
        client.nationalId,
        client.district.name,
        client.agent?.name,
        client.agentName,
      ].some((value) => value?.toLowerCase().includes(term));

      const matchesDistrict =
        !districtFilter || client.districtId === districtFilter;

      const matchesAgent =
        !agentFilter ||
        (agentFilter === "unassigned"
          ? !client.agent?.name && !client.agentName
          : agentFilter === "manual"
            ? !client.agentId && !!client.agentName
            : client.agentId === agentFilter);

      return matchesSearch && matchesDistrict && matchesAgent;
    });
  }, [clients, search, districtFilter, agentFilter]);

  function openRegistrationForm() {
    setEditingClient(null);
    setDistrictId("");
    setAgentSearch("");
    setSelectedAgentId("");
    setError("");
    setSuccess("");
    setShowForm(true);
  }

  function openEditForm(client: Client) {
    setEditingClient(client);
    setDistrictId(client.districtId);
    setAgentSearch(
      client.agent
        ? `${client.agent.name} (${client.agent.code})`
        : client.agentName || ""
    );
    setSelectedAgentId(client.agentId || "");
    setError("");
    setSuccess("");
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingClient(null);
    setDistrictId("");
    setAgentSearch("");
    setSelectedAgentId("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setSaving(true);

    const formElement = event.currentTarget;
    const form = new FormData(formElement);

    const payload = {
      firstName: String(form.get("firstName") || ""),
      lastName: String(form.get("lastName") || ""),
      phone: String(form.get("phone") || ""),
      nationalId: String(form.get("nationalId") || ""),
      address: String(form.get("address") || ""),
      districtId,
      agentId: selectedAgentId,
      agentName: selectedAgentId ? "" : agentSearch.trim(),
    };

    try {
      const response = await fetch(
        editingClient ? `/api/clients/${editingClient.id}` : "/api/clients",
        {
          method: editingClient ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to save client.");
      }

      const message = editingClient
        ? `Client ${editingClient.clientNumber} updated successfully.`
        : `Client ${data.client.clientNumber} registered successfully.`;

      closeForm();
      await loadClients();
      setSuccess(message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save client.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="clients-page">
      <header className="clients-heading">
        <div>
          <span className="clients-eyebrow">CLIENT MANAGEMENT</span>
          <h1>Clients</h1>
          <p>Register, organise and manage your borrowers.</p>
        </div>

        <button
          type="button"
          className="clients-primary-button"
          onClick={showForm ? closeForm : openRegistrationForm}
        >
          {showForm ? "Close Form" : "+ Register Client"}
        </button>
      </header>

      {error && (
        <p className="clients-error" role="alert">
          {error}
        </p>
      )}

      {success && (
        <p className="clients-success" role="status">
          {success}
        </p>
      )}

      {/* Summary cards show the current client allocation figures. */}
      <div className="clients-summary">
        <article className="clients-summary-card total">
          <span>Total Registered Clients</span>
          <strong>{loading ? "—" : clients.length}</strong>
          <small>All registered borrowers</small>
        </article>

        <article className="clients-summary-card assigned">
          <span>Clients with Agents</span>
          <strong>{loading ? "—" : assignedCount}</strong>
          <small>Assigned to a loan agent</small>
        </article>

        <article className="clients-summary-card unassigned">
          <span>Unassigned Clients</span>
          <strong>{loading ? "—" : unassignedCount}</strong>
          <small>Awaiting agent assignment</small>
        </article>
      </div>

      {showForm && (
        <form className="client-form" onSubmit={handleSubmit}>
          <div className="clients-form-heading">
            <div>
              <span className="clients-eyebrow">CLIENT DETAILS</span>
              <h2>{editingClient ? "Edit Client" : "Register New Client"}</h2>
              <p>Complete the information below.</p>
            </div>
          </div>

          <fieldset className="clients-form-group">
            <legend>Personal Information</legend>

            <label>
              First Name *
              <input
                name="firstName"
                required
                maxLength={100}
                defaultValue={editingClient?.firstName || ""}
              />
            </label>

            <label>
              Last Name *
              <input
                name="lastName"
                required
                maxLength={100}
                defaultValue={editingClient?.lastName || ""}
              />
            </label>

            <label>
              Phone Number
              <input
                name="phone"
                maxLength={30}
                defaultValue={editingClient?.phone || ""}
              />
            </label>

            <label>
              NRC / National ID
              <input
                name="nationalId"
                maxLength={50}
                defaultValue={editingClient?.nationalId || ""}
              />
            </label>

            <label className="clients-full-width">
              Physical Address
              <input
                name="address"
                maxLength={250}
                defaultValue={editingClient?.address || ""}
              />
            </label>
          </fieldset>

          <fieldset className="clients-form-group">
            <legend>Location and Agent Assignment</legend>

            <label>
              District *
              <select
                required
                value={districtId}
                onChange={(event) => {
                  setDistrictId(event.target.value);
                  setAgentSearch("");
                  setSelectedAgentId("");
                }}
              >
                <option value="">Select district</option>
                {districts.map((district) => (
                  <option key={district.id} value={district.id}>
                    {district.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Loan Agent (Optional)
              <input
                list="loan-agents"
                value={agentSearch}
                disabled={!districtId}
                placeholder="Search or type agent name"
                onChange={(event) => {
                  const value = event.target.value;
                  setAgentSearch(value);

                  const match = availableAgents.find(
                    (agent) => `${agent.name} (${agent.code})` === value
                  );

                  setSelectedAgentId(match?.id || "");
                }}
              />

              <datalist id="loan-agents">
                {availableAgents.map((agent) => (
                  <option
                    key={agent.id}
                    value={`${agent.name} (${agent.code})`}
                  />
                ))}
              </datalist>
            </label>
          </fieldset>

          <div className="clients-form-actions">
            <button
              type="button"
              className="clients-secondary-button"
              onClick={closeForm}
            >
              Cancel
            </button>

            <button
              type="submit"
              className="clients-primary-button"
              disabled={saving}
            >
              {saving
                ? "Saving..."
                : editingClient
                  ? "Update Client"
                  : "Save Client"}
            </button>
          </div>
        </form>
      )}

      <section className="clients-list-section">
        <div className="clients-list-heading">
          <div>
            <span className="clients-eyebrow">BORROWER DIRECTORY</span>
            <h2>Registered Clients</h2>
            <p>Search and filter your client records.</p>
          </div>

          <span className="clients-result-count">
            {loading ? "Loading..." : `${filteredClients.length} results`}
          </span>
        </div>

        <div className="clients-toolbar">
          <input
            aria-label="Search clients"
            placeholder="Search name, client number, phone or NRC..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          <select
            aria-label="Filter by district"
            value={districtFilter}
            onChange={(event) => setDistrictFilter(event.target.value)}
          >
            <option value="">All Districts</option>
            {districts.map((district) => (
              <option key={district.id} value={district.id}>
                {district.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by loan agent"
            value={agentFilter}
            onChange={(event) => setAgentFilter(event.target.value)}
          >
            <option value="">All Loan Agents</option>
            {agents.map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.name} ({agent.code})
              </option>
            ))}
            <option value="manual">Manually Entered Agents</option>
            <option value="unassigned">Unassigned</option>
          </select>
        </div>

        <div className="clients-table-wrap">
          {loading ? (
            <p className="clients-empty">Loading clients...</p>
          ) : (
            <table className="clients-table">
              <thead>
                <tr>
                  <th>Client No.</th>
                  <th>Client Name</th>
                  <th>Phone</th>
                  <th>District</th>
                  <th>Loan Agent</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredClients.map((client) => (
                  <tr key={client.id}>
                    <td className="clients-number">{client.clientNumber}</td>
                    <td>
                      <Link
                        className="clients-name-link"
                        href={`/clients/${client.id}`}
                      >
                        {client.firstName} {client.lastName}
                      </Link>
                    </td>
                    <td>{client.phone || "—"}</td>
                    <td>{client.district.name}</td>
                    <td>
                      {client.agent?.name || client.agentName || (
                        <span className="clients-unassigned">Unassigned</span>
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="clients-edit-button"
                        onClick={() => openEditForm(client)}
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}

                {filteredClients.length === 0 && (
                  <tr>
                    <td colSpan={6} className="clients-empty">
                      No clients match your search or filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </section>
  );
}
