
"use client";

import { useEffect, useState, type FormEvent } from "react";
import WasteWiseMap from "@/components/WasteWiseMap";
import LogisticsWeatherPanel from "@/components/LogisticsWeatherPanel";
type Role = "generator" | "recycler" | "buyer";

type CityOption = {
  city: string;
  state: string;
  lat: number;
  lng: number;
};

const roleLabels: Record<Role, string> = {
  generator: "Generator",
  recycler: "Recycler",
  buyer: "Buyer",
};

function CityAutocomplete({
  label,
  placeholder,
  onSelect,
}: {
  label: string;
  placeholder: string;
  onSelect: (city: CityOption | null) => void;
}) {
  const [value, setValue] = useState("");
  const [suggestions, setSuggestions] = useState<CityOption[]>([]);
  const [selected, setSelected] = useState(false);

  useEffect(() => {
    const query = value.trim();

    if (query.length < 2 || selected) {
      setSuggestions([]);
      return;
    }

    const controller = new AbortController();

    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/logistics/route?q=${encodeURIComponent(query)}`,
          { signal: controller.signal }
        );

        if (!response.ok) return;

        const data = await response.json();
        setSuggestions(data.results || []);
      } catch (error) {
        if (error instanceof Error && error.name !== "AbortError") {
          console.error("City suggestions error:", error);
        }
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value, selected]);

  function handleChange(newValue: string) {
    setValue(newValue);
    setSelected(false);
    setSuggestions([]);
    onSelect(null);
  }

  function chooseCity(city: CityOption) {
    setValue(`${city.city}, ${city.state}`);
    setSelected(true);
    setSuggestions([]);
    onSelect(city);
  }

  return (
    <div className="relative">
      <label className="mb-2 block text-sm font-medium text-gray-700">
        {label}
      </label>

      <input
        required
        value={value}
        onChange={(e) => handleChange(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        className="w-full rounded-lg border border-gray-300 p-3 text-gray-900 outline-none focus:border-emerald-600"
      />

      {suggestions.length > 0 && (
        <div className="absolute z-[1000] mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg">
          {suggestions.map((city, index) => (
            <button
              type="button"
              key={`${city.city}-${city.state}-${city.lat}-${index}`}
              onClick={() => chooseCity(city)}
              className="block w-full border-b border-gray-100 px-4 py-3 text-left hover:bg-emerald-50"
            >
              <span className="block font-medium text-gray-900">
                {city.city}
              </span>
              <span className="text-sm text-gray-500">
                {city.state}, India
              </span>
            </button>
          ))}
        </div>
      )}

      {selected && (
        <p className="mt-1 text-xs text-emerald-700">
          Location selected successfully.
        </p>
      )}
    </div>
  );
}

export default function LogisticsPlanner({
  userRole,
  advancedLogisticsEnabled,
}: {
  userRole: Role;
  advancedLogisticsEnabled: boolean;
}) {
  const counterparties: Role[] =
    userRole === "recycler"
      ? ["generator", "buyer"]
      : userRole === "generator"
        ? ["recycler"]
        : ["recycler"];

  const [otherRole, setOtherRole] = useState<Role>(
    userRole === "recycler" ? "generator" : "recycler"
  );

  const [origin, setOrigin] = useState<CityOption | null>(null);
  const [destination, setDestination] = useState<CityOption | null>(null);
  const [stops, setStops] = useState<(CityOption | null)[]>([]);
  const [advancedMode, setAdvancedMode] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [error, setError] = useState("");

  const fromRole: Role =
    userRole === "generator" || otherRole === "generator"
      ? "generator"
      : "recycler";

  const toRole: Role =
    userRole === "buyer" || otherRole === "buyer"
      ? "buyer"
      : "recycler";

  const journeyTitle = `${roleLabels[fromRole]} → ${roleLabels[toRole]}`;

  function handleOtherRoleChange(value: Role) {
    setOtherRole(value);
    setOrigin(null);
    setDestination(null);
    setStops([]);
    setShowMap(false);
    setError("");
  }

  function addStop() {
    if (stops.length >= 5) return;

    setStops((current) => [...current, null]);
    setShowMap(false);
    setError("");
  }

  function removeStop(index: number) {
    setStops((current) => current.filter((_, i) => i !== index));
    setShowMap(false);
    setError("");
  }

  function updateStop(index: number, city: CityOption | null) {
    setStops((current) =>
      current.map((stop, i) => (i === index ? city : stop))
    );
    setShowMap(false);
    setError("");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!origin || !destination) {
      setError("Please select both locations from the suggestions.");
      return;
    }

    if (advancedMode) {
      if (!advancedLogisticsEnabled) {
        setError(
          "Multi-stop route optimisation requires the Professional or Enterprise plan."
        );
        return;
      }

      if (stops.length === 0 || stops.some((stop) => !stop)) {
        setError(
          "Please add and select at least one intermediate stop."
        );
        return;
      }
    }

    setError("");
    setShowMap(true);
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <p className="text-sm font-medium text-emerald-600">
          WASTEWISE LOGISTICS INTELLIGENCE
        </p>

        <h1 className="mt-2 text-3xl font-bold text-gray-900">
          Logistics & Route Planner
        </h1>

        <p className="mt-2 text-gray-500">
          Calculate road distance, estimate driving time and plan
          multi-stop journeys between participating businesses.
        </p>
      </div>
      <LogisticsWeatherPanel />
      <div className="rounded-2xl border border-gray-200 bg-white p-6">
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="mb-2 block text-sm font-semibold text-gray-700">
              Your Role
            </label>
            <select
              value={userRole}
              disabled
              className="w-full rounded-lg border border-gray-300 bg-gray-100 p-3 text-gray-700"
            >
              <option value={userRole}>{roleLabels[userRole]}</option>
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-gray-700">
              Other Party&apos;s Role
            </label>
            <select
              value={otherRole}
              onChange={(e) =>
                handleOtherRoleChange(e.target.value as Role)
              }
              className="w-full rounded-lg border border-gray-300 bg-white p-3 text-gray-900 outline-none focus:border-emerald-600"
            >
              {counterparties.map((role) => (
                <option key={role} value={role}>
                  {roleLabels[role]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-5 rounded-lg bg-emerald-50 p-4">
          <p className="text-sm font-semibold text-emerald-800">
            Selected Journey
          </p>
          <p className="mt-1 text-lg font-bold text-emerald-900">
            {journeyTitle}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-6">
        <h2 className="font-semibold text-gray-900">Planning Mode</h2>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => {
              setAdvancedMode(false);
              setStops([]);
              setShowMap(false);
              setError("");
            }}
            className={`rounded-xl border p-4 text-left ${
              !advancedMode
                ? "border-emerald-600 bg-emerald-50"
                : "border-gray-200 hover:bg-gray-50"
            }`}
          >
            <span className="block font-semibold text-gray-900">
              Basic Route
            </span>
            <span className="mt-1 block text-sm text-gray-600">
              One origin and one destination with road distance and
              estimated driving time.
            </span>
            <span className="mt-2 block text-xs font-medium text-emerald-700">
              Available on all plans
            </span>
          </button>

          <button
            type="button"
            disabled={!advancedLogisticsEnabled}
            onClick={() => {
              setAdvancedMode(true);
              setStops([]);
              setShowMap(false);
              setError("");
            }}
            className={`rounded-xl border p-4 text-left ${
              advancedMode
                ? "border-emerald-600 bg-emerald-50"
                : "border-gray-200"
            } ${
              !advancedLogisticsEnabled
                ? "cursor-not-allowed bg-gray-50 opacity-70"
                : "hover:bg-gray-50"
            }`}
          >
            <span className="block font-semibold text-gray-900">
              Multi-Stop Route Optimisation
            </span>
            <span className="mt-1 block text-sm text-gray-600">
              Add intermediate locations and automatically calculate
              an optimised visit order.
            </span>
            <span className="mt-2 block text-xs font-medium text-emerald-700">
              {advancedLogisticsEnabled
                ? "Enabled on your plan"
                : "Professional / Enterprise feature"}
            </span>
          </button>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="grid gap-5 rounded-2xl border border-gray-200 bg-white p-6 md:grid-cols-2"
      >
        <CityAutocomplete
          key={`origin-${fromRole}-${toRole}`}
          label={`${roleLabels[fromRole]} Location`}
          placeholder="Type a city name, e.g. Mum..."
          onSelect={(city) => {
            setOrigin(city);
            setShowMap(false);
          }}
        />

        <CityAutocomplete
          key={`destination-${fromRole}-${toRole}`}
          label={`${roleLabels[toRole]} Location`}
          placeholder="Type a city name, e.g. Pat... "
          onSelect={(city) => {
            setDestination(city);
            setShowMap(false);
          }}
        />

        {advancedMode && (
          <div className="space-y-4 md:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-gray-900">
                  Intermediate Stops
                </h3>
                <p className="text-sm text-gray-500">
                  Add up to five locations for automatic stop-order
                  optimisation.
                </p>
              </div>

              <button
                type="button"
                onClick={addStop}
                disabled={stops.length >= 5}
                className="rounded-lg border border-emerald-700 px-4 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                + Add Stop
              </button>
            </div>

            {stops.map((stop, index) => (
              <div
                key={index}
                className="grid items-end gap-3 sm:grid-cols-[1fr_auto]"
              >
                <CityAutocomplete
                  key={`stop-${index}`}
                  label={`Intermediate Stop ${index + 1}`}
                  placeholder="Type a city name..."
                  onSelect={(city) => updateStop(index, city)}
                />

                <button
                  type="button"
                  onClick={() => removeStop(index)}
                  className="rounded-lg border border-red-200 px-4 py-3 text-sm font-medium text-red-600 hover:bg-red-50"
                >
                  Remove
                </button>
              </div>
            ))}

            {stops.length === 0 && (
              <p className="rounded-lg bg-gray-50 p-4 text-sm text-gray-600">
                No intermediate stops added yet. Add at least one stop
                to optimise a multi-stop journey.
              </p>
            )}
          </div>
        )}

        {error && (
          <p className="text-sm text-red-600 md:col-span-2">
            {error}
          </p>
        )}

        <button
          type="submit"
          className="rounded-lg bg-emerald-700 px-5 py-3 font-semibold text-white hover:bg-emerald-800 md:col-span-2"
        >
          {advancedMode ? "Optimise Multi-Stop Route" : "Calculate Route"}
        </button>
      </form>

      {showMap && origin && destination && (
        <div className="rounded-2xl border border-gray-200 bg-white p-5">
          <h2 className="mb-4 text-xl font-semibold text-gray-900">
            Route Analysis: {journeyTitle}
          </h2>

          <WasteWiseMap
            key={`${advancedMode}-${fromRole}-${toRole}-${origin.lat}-${origin.lng}-${destination.lat}-${destination.lng}-${stops.map((s) => s ? `${s.lat},${s.lng}` : "empty").join("|")}`}
            origin={origin}
            destination={destination}
            stops={
              advancedMode
                ? (stops.filter((stop): stop is CityOption => stop !== null))
                : []
            }
            optimize={advancedMode}
            originLabel={`${roleLabels[fromRole]} Location`}
            destinationLabel={`${roleLabels[toRole]} Location`}
          />
        </div>
      )}
    </div>
  );
}
