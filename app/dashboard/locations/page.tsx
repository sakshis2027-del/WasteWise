
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Location = {
  id: string;
  business_name: string;
  business_type: string;
  city: string | null;
  state: string | null;
  created_at: string;
};

async function readResponse(response: Response) {
  const contentType = response.headers.get("content-type") || "";

  if (!contentType.includes("application/json")) {
    throw new Error("The server returned an invalid response. Please refresh and try again.");
  }

  return response.json();
}

export default function LocationsPage() {
  const router = useRouter();

  const [locations, setLocations] = useState<Location[]>([]);
  const [activeBusinessId, setActiveBusinessId] = useState("");
  const [selectedBusinessId, setSelectedBusinessId] = useState("");
  const [hasMultiLocation, setHasMultiLocation] = useState(false);

  const [businessName, setBusinessName] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [locked, setLocked] = useState(false);
  const [message, setMessage] = useState("");

  async function loadLocations() {
    setLoading(true);
    setMessage("");

    try {
      const locationsResponse = await fetch("/api/business/locations", {
        cache: "no-store",
      });
      const locationsResult = await readResponse(locationsResponse);

      if (locationsResponse.status === 403) {
        setLocked(true);
        return;
      }

      if (!locationsResponse.ok) {
        throw new Error(locationsResult.error || "Unable to load locations.");
      }

      const activeResponse = await fetch(
        "/api/business/locations/active-location",
        { cache: "no-store" }
      );
      const activeResult = await readResponse(activeResponse);

      if (!activeResponse.ok) {
        throw new Error(activeResult.error || "Unable to load the active location.");
      }

      const loadedLocations: Location[] =
        locationsResult.locations || activeResult.businesses || [];

      setLocations(loadedLocations);
      setActiveBusinessId(activeResult.activeBusiness?.id || "");
      setSelectedBusinessId(activeResult.activeBusiness?.id || "");
      setHasMultiLocation(activeResult.hasMultiLocation === true);
      setLocked(false);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to load locations."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadLocations();
  }, []);

  async function switchLocation() {
    if (
      !selectedBusinessId ||
      selectedBusinessId === activeBusinessId ||
      switching
    ) {
      return;
    }

    setSwitching(true);
    setMessage("");

    try {
      const response = await fetch(
        "/api/business/locations/active-location",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ businessId: selectedBusinessId }),
        }
      );

      const result = await readResponse(response);

      if (!response.ok) {
        throw new Error(result.error || "Unable to switch location.");
      }

      setActiveBusinessId(result.activeBusiness.id);
      setSelectedBusinessId(result.activeBusiness.id);
      setMessage("Active location changed successfully.");

      router.refresh();
    } catch (error) {
      setSelectedBusinessId(activeBusinessId);
      setMessage(
        error instanceof Error ? error.message : "Unable to switch location."
      );
    } finally {
      setSwitching(false);
    }
  }

  async function addLocation(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setMessage("");

    try {
      const response = await fetch("/api/business/locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          business_name: businessName,
          city,
          state,
        }),
      });

      const result = await readResponse(response);

      if (!response.ok) {
        throw new Error(result.error || "Unable to add location.");
      }

      setBusinessName("");
      setCity("");
      setState("");
      setMessage("Location added successfully.");

      await loadLocations();
      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to add location."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="p-8 text-gray-700">Loading locations...</p>;
  }

  if (locked) {
    return (
      <main className="mx-auto max-w-3xl rounded-xl border border-emerald-200 bg-white p-8">
        <h1 className="text-2xl font-bold text-gray-900">
          Enterprise Multi-location Management
        </h1>
        <p className="mt-3 text-gray-600">
          Manage multiple business locations under one organisation with the
          Enterprise plan.
        </p>
        <a
          href="/dashboard/plans"
          className="mt-6 inline-block rounded-lg bg-emerald-700 px-5 py-3 font-semibold text-white"
        >
          Upgrade to Enterprise
        </a>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl space-y-7">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">
          Multi-location Management
        </h1>
        <p className="mt-2 text-gray-600">
          Manage your organisation's registered business locations.
        </p>
      </div>

      <section className="rounded-xl border bg-white p-6 shadow-sm">
        <h2 className="text-xl font-bold text-gray-900">Add a location</h2>

        <form onSubmit={addLocation} className="mt-5 grid gap-4 sm:grid-cols-2">
          <input
            required
            maxLength={120}
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            placeholder="Location / business name"
            className="rounded-lg border p-3 text-gray-900"
          />

          <input
            required
            maxLength={80}
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="City"
            className="rounded-lg border p-3 text-gray-900"
          />

          <input
            required
            maxLength={80}
            value={state}
            onChange={(e) => setState(e.target.value)}
            placeholder="State"
            className="rounded-lg border p-3 text-gray-900"
          />

          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-emerald-700 p-3 font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {saving ? "Adding..." : "Add Location"}
          </button>
        </form>

        {message && (
          <p className="mt-4 text-sm text-gray-700">{message}</p>
        )}
      </section>

      <section className="rounded-xl border bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-gray-900">
            Registered Locations
          </h2>
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-800">
            {locations.length} locations
          </span>
        </div>

        {locations.length > 1 && (
          <div className="mt-5 rounded-lg border border-emerald-100 bg-emerald-50 p-4">
            <label
              htmlFor="management-active-location"
              className="mb-2 block text-sm font-semibold text-gray-800"
            >
              Select active business location
            </label>

            <div className="flex flex-wrap gap-3">
              <select
                id="management-active-location"
                value={selectedBusinessId}
                disabled={!hasMultiLocation || switching}
                onChange={(e) => setSelectedBusinessId(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white p-3 text-gray-900 disabled:bg-gray-100"
              >
                {locations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.business_name}
                    {location.city ? ` — ${location.city}` : ""}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={switchLocation}
                disabled={
                  !hasMultiLocation ||
                  switching ||
                  !selectedBusinessId ||
                  selectedBusinessId === activeBusinessId
                }
                className="rounded-lg bg-emerald-700 px-6 py-3 font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {switching ? "Switching..." : "Switch"}
              </button>
            </div>

            <p className="mt-2 text-sm text-gray-600">
              Current active location:{" "}
              <strong>
                {locations.find((location) => location.id === activeBusinessId)
                  ?.business_name || "Not selected"}
              </strong>
            </p>

            {!hasMultiLocation && (
              <p className="mt-2 text-xs text-gray-600">
                Enterprise plan required to switch between locations.
              </p>
            )}
          </div>
        )}

        {locations.length === 0 ? (
          <p className="py-8 text-center text-gray-500">
            No business locations found.
          </p>
        ) : (
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {locations.map((location) => (
              <div
                key={location.id}
                className={`rounded-lg border p-5 ${
                  location.id === activeBusinessId
                    ? "border-emerald-500 bg-emerald-50"
                    : ""
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-gray-900">
                    {location.business_name}
                  </h3>

                  {location.id === activeBusinessId && (
                    <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                      Active
                    </span>
                  )}
                </div>

                <p className="mt-1 text-sm capitalize text-emerald-700">
                  {location.business_type}
                </p>
                <p className="mt-3 text-sm text-gray-600">
                  {location.city}, {location.state}
                </p>
                <p className="mt-2 text-xs text-gray-400">
                  Added{" "}
                  {new Date(location.created_at).toLocaleDateString("en-IN")}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
