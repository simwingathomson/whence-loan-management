"use client";

import { FormEvent, useMemo, useState } from "react";

type District = {
  id: string;
  name: string;
  _count: {
    agents: number;
    clients: number;
  };
};

type DistrictsManagerProps = {
  initialDistricts: {
    id: string;
    name: string;
  }[];
};

export default function DistrictsManager({
  initialDistricts,
}: DistrictsManagerProps) {
  const [districts, setDistricts] = useState<District[]>(
    initialDistricts.map((district) => ({
      ...district,
      _count: { agents: 0, clients: 0 },
    }))
  );
  const [search, setSearch] = useState("");
  const [name, setName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function loadDistricts() {
    const response = await fetch("/api/districts");
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to load districts.");
    }

    setDistricts(data.districts);
  }

  const filteredDistricts = useMemo(
    () =>
      districts.filter((district) =>
        district.name.toLowerCase().includes(search.toLowerCase())
      ),
    [districts, search]
  );

  function editDistrict(district: District) {
    setEditingId(district.id);
    setName(district.name);
    setMessage("");
  }

  function cancelEdit() {
    setEditingId(null);
    setName("");
    setMessage("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");

    try {
      const response = await fetch(
        editingId ? `/api/districts/${editingId}` : "/api/districts",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to save district.");
      }

      await loadDistricts();
      setName("");
      setEditingId(null);
      setMessage(editingId ? "District updated successfully." : "District registered successfully.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="districts-page">
      <div>
        <h1 className="text-2xl font-bold">District Management</h1>
        <p className="mt-1 text-sm text-gray-500">
          Register and manage WHENCE operating districts.
        </p>
      </div>

      <div className="rounded-xl border bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold">
          {editingId ? "Edit District" : "Register New District"}
        </h2>

        <form onSubmit={handleSubmit} className="flex flex-wrap gap-3">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Enter district name"
            minLength={2}
            maxLength={100}
            required
            className="min-w-0 flex-1 rounded-lg border px-4 py-3"
          />

          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-blue-700 px-5 py-3 font-medium text-white disabled:opacity-50"
          >
            {saving ? "Saving..." : editingId ? "Update District" : "Register District"}
          </button>

          {editingId && (
            <button
              type="button"
              onClick={cancelEdit}
              className="rounded-lg border px-5 py-3"
            >
              Cancel
            </button>
          )}
        </form>

        {message && (
          <p className="mt-3 text-sm" role="status">
            {message}
          </p>
        )}
      </div>

      <div className="rounded-xl border bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Registered Districts</h2>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search districts..."
            className="rounded-lg border px-4 py-2"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b text-gray-500">
                <th className="py-3 pr-4">District</th>
                <th className="py-3 pr-4">Loan Agents</th>
                <th className="py-3 pr-4">Clients</th>
                <th className="py-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredDistricts.map((district) => (
                <tr key={district.id} className="border-b last:border-0">
                  <td className="py-4 pr-4 font-medium">{district.name}</td>
                  <td className="py-4 pr-4">{district._count.agents}</td>
                  <td className="py-4 pr-4">{district._count.clients}</td>
                  <td className="py-4">
                    <button
                      onClick={() => editDistrict(district)}
                      className="font-medium text-blue-700 hover:underline"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}

              {filteredDistricts.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-gray-500">
                    No districts found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
