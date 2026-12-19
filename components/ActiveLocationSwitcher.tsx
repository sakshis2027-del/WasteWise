
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Business = {
  id: string;
  business_name: string;
  business_type: string;
  city: string | null;
  state: string | null;
};

type Props = {
  businesses: Business[];
  activeBusinessId: string;
  hasMultiLocation: boolean;
};

async function readResponse(response: Response) {
  const contentType = response.headers.get("content-type") || "";

  if (!contentType.includes("application/json")) {
    throw new Error("The location API returned an invalid response. Please refresh and try again.");
  }

  return response.json();
}

export default function ActiveLocationSwitcher({
  businesses,
  activeBusinessId,
  hasMultiLocation,
}: Props) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState(activeBusinessId);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    setSelectedId(activeBusinessId);
  }, [activeBusinessId]);

  if (businesses.length === 0) return null;

  async function switchLocation() {
    if (!selectedId || selectedId === activeBusinessId || saving) return;

    setSaving(true);
    setMessage("");

    try {
      const response = await fetch(
        "/api/business/locations/active-location",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ businessId: selectedId }),
        }
      );

      const result = await readResponse(response);

      if (!response.ok) {
        throw new Error(result.error || "Location switch failed.");
      }

      setMessage("Location switched successfully.");
      router.refresh();
    } catch (error) {
      setSelectedId(activeBusinessId);
      setMessage(
        error instanceof Error ? error.message : "Could not switch location."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <label
        htmlFor="active-business-location"
        className="text-sm font-medium text-gray-600"
      >
        Active location
      </label>

      <select
        id="active-business-location"
        value={selectedId}
        disabled={saving || (businesses.length > 1 && !hasMultiLocation)}
        onChange={(event) => {
          setSelectedId(event.target.value);
          setMessage("");
        }}
        className="max-w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 disabled:cursor-not-allowed disabled:bg-gray-100"
      >
        {businesses.map((business) => (
          <option key={business.id} value={business.id}>
            {business.business_name}
            {business.city ? ` — ${business.city}` : ""}
          </option>
        ))}
      </select>

      {businesses.length > 1 && hasMultiLocation && (
        <button
          type="button"
          onClick={switchLocation}
          disabled={saving || selectedId === activeBusinessId}
          className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? "Switching..." : "Switch"}
        </button>
      )}

      {message && (
        <span className="w-full text-xs text-gray-600">{message}</span>
      )}

      {businesses.length > 1 && !hasMultiLocation && (
        <span className="w-full text-xs text-gray-500">
          Enterprise plan required to switch between locations.
        </span>
      )}
    </div>
  );
}
