
"use client";

import { useEffect, useMemo, useState } from "react";

type District = {
  id: string;
  name: string;
};

type Agent = {
  id: string;
  code: string;
  name: string;
  phone: string | null;
  districtId: string;
  district: { name: string };
  _count: { clients: number; loans: number };
};

type Client = {
  id: string;
  clientNumber: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  district: { name: string };
};

export default function AgentsManager({
  districts,
}: {
  districts: District[];
}) {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [search, setSearch] = useState("");
  const [districtFilter, setDistrictFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadingClients, setLoadingClients] = useState(false);
  const [message, setMessage] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedAgent, setSelectedAgent] = useState<Agent | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [form, setForm] = useState({
    code: "",
    name: "",
    phone: "",
    districtId: "",
  });

  // Load registered agents from the existing API.
  async function loadAgents() {
    try {
      const response = await fetch("/api/agents");
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to load agents.");
      }

      setAgents(data.agents);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to load agents."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAgents();
  }, []);

  // Calculate the directory totals from the existing agent records.
  const totals = useMemo(
    () => ({
      clients: agents.reduce((sum, agent) => sum + agent._count.clients, 0),
      loans: agents.reduce((sum, agent) => sum + agent._count.loans, 0),
      districts: new Set(agents.map((agent) => agent.districtId)).size,
    }),
    [agents]
  );

  const filteredAgents = useMemo(() => {
    const term = search.toLowerCase().trim();

    return agents.filter((agent) => {
      const matchesSearch =
        !term ||
        [
          agent.name,
          agent.code,
          agent.phone || "",
          agent.district.name,
        ].some((value) => value.toLowerCase().includes(term));

      const matchesDistrict =
        !districtFilter || agent.districtId === districtFilter;

      return matchesSearch && matchesDistrict;
    });
  }, [agents, search, districtFilter]);

  function resetForm() {
    setForm({ code: "", name: "", phone: "", districtId: "" });
    setEditingId(null);
  }

  function startEditing(agent: Agent) {
    setEditingId(agent.id);
    setForm({
      code: agent.code,
      name: agent.name,
      phone: agent.phone || "",
      districtId: agent.districtId,
    });
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveAgent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");

    try {
      const response = await fetch(
        editingId ? `/api/agents/${editingId}` : "/api/agents",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to save agent.");
      }

      setMessage(
        editingId
          ? "Agent details updated successfully."
          : "Agent registered successfully."
      );

      resetForm();
      await loadAgents();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to save agent."
      );
    } finally {
      setSaving(false);
    }
  }

  async function viewClients(agent: Agent) {
    setSelectedAgent(agent);
    setClients([]);
    setLoadingClients(true);
    setMessage("");

    try {
      const response = await fetch("/api/clients");
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to load clients.");
      }

      setClients(
        data.clients.filter(
          (client: { agentId: string | null }) => client.agentId === agent.id
        )
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to load clients."
      );
    } finally {
      setLoadingClients(false);
    }
  }

  return (
    <section className="agents-page">
      <div className="agents-heading">
        <div>
          <span className="agents-eyebrow">TEAM MANAGEMENT</span>
          <h1>Loan Agents</h1>
          <p>Manage your loan agents, district assignments and client portfolios.</p>
        </div>

        <button
          type="button"
          className="agents-primary-button"
          onClick={() => {
            resetForm();
            setMessage("");
          }}
        >
          {editingId ? "Cancel Editing" : "Register New Agent"}
        </button>
      </div>

      {message && (
        <p role="status" className="agents-message">
          {message}
        </p>
      )}

      <div className="agents-summary">
        <article className="agents-summary-card">
          <span>Registered Agents</span>
          <strong>{agents.length}</strong>
          <small>Total agent records</small>
        </article>

        <article className="agents-summary-card assigned">
          <span>Assigned Clients</span>
          <strong>{totals.clients}</strong>
          <small>Clients linked to registered agents</small>
        </article>

        <article className="agents-summary-card loans">
          <span>Managed Loans</span>
          <strong>{totals.loans}</strong>
          <small>Loans assigned to these agents</small>
        </article>
      </div>

      <form onSubmit={saveAgent} className="agents-form">
        <div className="agents-form-heading">
          <div>
            <span className="agents-eyebrow">AGENT INFORMATION</span>
            <h2>{editingId ? "Edit Loan Agent" : "Register Loan Agent"}</h2>
            <p>
              Enter the agent's details and assign their operating district.
            </p>
          </div>
        </div>

        <fieldset className="agents-form-group">
          <legend>Personal and Contact Details</legend>

          <label>
            Agent Code
            <input
              required
              maxLength={30}
              value={form.code}
              onChange={(event) =>
                setForm({ ...form, code: event.target.value })
              }
              placeholder="e.g. AGT-001"
            />
          </label>

          <label>
            Full Name
            <input
              required
              maxLength={100}
              value={form.name}
              onChange={(event) =>
                setForm({ ...form, name: event.target.value })
              }
              placeholder="Enter agent full name"
            />
          </label>

          <label>
            Phone Number
            <input
              maxLength={30}
              value={form.phone}
              onChange={(event) =>
                setForm({ ...form, phone: event.target.value })
              }
              placeholder="Enter phone number"
            />
          </label>

          <label>
            Assigned District
            <select
              required
              value={form.districtId}
              onChange={(event) =>
                setForm({ ...form, districtId: event.target.value })
              }
            >
              <option value="">Select district</option>
              {districts.map((district) => (
                <option key={district.id} value={district.id}>
                  {district.name}
                </option>
              ))}
            </select>
          </label>
        </fieldset>

        <div className="agents-form-actions">
          {editingId && (
            <button
              type="button"
              className="agents-secondary-button"
              onClick={resetForm}
              disabled={saving}
            >
              Cancel
            </button>
          )}

          <button
            type="submit"
            className="agents-primary-button"
            disabled={saving}
          >
            {saving
              ? "Saving..."
              : editingId
                ? "Update Agent"
                : "Register Agent"}
          </button>
        </div>
      </form>

      <section className="agents-list-section">
        <div className="agents-list-heading">
          <div>
            <span className="agents-eyebrow">AGENT DIRECTORY</span>
            <h2>Registered Agents</h2>
            <p>Search, filter and manage your registered loan agents.</p>
          </div>

          <span className="agents-result-count">
            {filteredAgents.length} agents
          </span>
        </div>

        <div className="agents-toolbar">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, code, phone or district"
            aria-label="Search agents"
          />

          <select
            value={districtFilter}
            onChange={(event) => setDistrictFilter(event.target.value)}
            aria-label="Filter agents by district"
          >
            <option value="">All Districts</option>
            {districts.map((district) => (
              <option key={district.id} value={district.id}>
                {district.name}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <p>Loading agents...</p>
        ) : filteredAgents.length === 0 ? (
          <p className="agents-empty">No loan agents found.</p>
        ) : (
          <div className="agents-table-wrap">
            <table className="agents-table">
              <thead>
                <tr>
                  <th>Agent Code</th>
                  <th>Full Name</th>
                  <th>Phone</th>
                  <th>District</th>
                  <th>Clients</th>
                  <th>Loans</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredAgents.map((agent) => (
                  <tr key={agent.id}>
                    <td className="agents-code">{agent.code}</td>
                    <td>{agent.name}</td>
                    <td>{agent.phone || "—"}</td>
                    <td>{agent.district.name}</td>
                    <td>{agent._count.clients}</td>
                    <td>{agent._count.loans}</td>
                    <td>
                      <div className="agents-table-actions">
                        <button
                          type="button"
                          className="agents-edit-button"
                          onClick={() => startEditing(agent)}
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          className="agents-view-button"
                          onClick={() => viewClients(agent)}
                        >
                          Clients
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedAgent && (
        <section className="agents-list-section">
          <div className="agents-list-heading">
            <div>
              <span className="agents-eyebrow">CLIENT PORTFOLIO</span>
              <h2>Clients assigned to {selectedAgent.name}</h2>
              <p>
                {selectedAgent.code} · {selectedAgent.district.name}
              </p>
            </div>

            <button
              type="button"
              className="agents-secondary-button"
              onClick={() => {
                setSelectedAgent(null);
                setClients([]);
              }}
            >
              Close
            </button>
          </div>

          {loadingClients ? (
            <p>Loading assigned clients...</p>
          ) : clients.length === 0 ? (
            <p className="agents-empty">
              No clients are currently assigned to this agent.
            </p>
          ) : (
            <div className="agents-table-wrap">
              <table className="agents-table">
                <thead>
                  <tr>
                    <th>Client Number</th>
                    <th>Full Name</th>
                    <th>Phone</th>
                    <th>District</th>
                  </tr>
                </thead>

                <tbody>
                  {clients.map((client) => (
                    <tr key={client.id}>
                      <td className="agents-code">{client.clientNumber}</td>
                      <td>
                        {client.firstName} {client.lastName}
                      </td>
                      <td>{client.phone || "—"}</td>
                      <td>{client.district.name}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </section>
  );
}
