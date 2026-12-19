
"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type WeatherLocation = {
  locationId: string;
  locationName: string;
  city: string;
  state: string;
  temperature?: number;
  humidity?: number | null;
  precipitationProbability?: number;
  precipitation?: number;
  windSpeed?: number;
  condition?: string;
  alerts?: string[];
  error?: string;
};

type SavedLocation = {
  id: string;
  location_name: string;
  city: string;
  state: string;
};

export default function WeatherPage() {
  const [locations, setLocations] = useState<WeatherLocation[]>([]);
  const [savedLocations, setSavedLocations] = useState<SavedLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [adding, setAdding] = useState(false);
  const [removingId, setRemovingId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [plan, setPlan] = useState("");
  const [limit, setLimit] = useState<number | null>(5);

  const [locationName, setLocationName] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");

  const loadWeather = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const weatherResponse = await fetch("/api/weather", {
        cache: "no-store",
      });
      const weatherData = await weatherResponse.json();

      if (!weatherResponse.ok) {
        throw new Error(weatherData.error || "Unable to load weather.");
      }

      const locationsResponse = await fetch("/api/weather/locations", {
        cache: "no-store",
      });
      const locationsData = await locationsResponse.json();

      if (!locationsResponse.ok) {
        throw new Error(
          locationsData.error || "Unable to load monitored locations."
        );
      }

      setLocations(weatherData.locations || []);
      setSavedLocations(locationsData.locations || []);
      setPlan(locationsData.plan || "");
      setLimit(locationsData.limit ?? null);
      setMessage("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load weather."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  async function addLocation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAdding(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/weather/locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          locationName,
          city,
          state,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to add location.");
      }

      setLocationName("");
      setCity("");
      setState("");
      setMessage("Weather monitoring location added successfully.");
      await loadWeather();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to add location."
      );
    } finally {
      setAdding(false);
    }
  }

  async function removeLocation(id: string) {
    if (!window.confirm("Remove this monitored weather location?")) return;

    setRemovingId(id);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/weather/locations", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to remove location.");
      }

      setMessage("Monitored location removed successfully.");
      await loadWeather();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to remove location."
      );
    } finally {
      setRemovingId("");
    }
  }

  async function generateAlerts() {
    setChecking(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/weather", {
        method: "POST",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to generate alerts.");
      }

      const total = (data.results || []).reduce(
        (sum: number, item: { notificationsCreated?: number }) =>
          sum + (item.notificationsCreated || 0),
        0
      );

      setMessage(
        `Weather check completed. ${total} new notification(s) created.`
      );

      await loadWeather();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to generate alerts."
      );
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadWeather();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadWeather]);

  const totalAlerts = locations.reduce(
    (sum, location) => sum + (location.alerts?.length || 0),
    0
  );

  const atLimit = limit !== null && savedLocations.length >= limit;

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-emerald-700">
            WASTEWISE INTELLIGENCE
          </p>
          <h1 className="mt-2 text-3xl font-bold text-gray-900">
            Weather Alerts
          </h1>
          <p className="mt-2 text-gray-500">
            Monitor weather conditions affecting your selected locations.
          </p>
        </div>

        <div className="flex gap-3">
          <button
            onClick={() => void loadWeather()}
            disabled={loading || checking}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Refresh
          </button>

          <button
            onClick={() => void generateAlerts()}
            disabled={loading || checking || savedLocations.length === 0}
            className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {checking ? "Checking..." : "Check & Generate Alerts"}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {message && (
        <div className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-800">
          {message}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border bg-white p-5">
          <p className="text-sm text-gray-500">Monitored locations</p>
          <p className="mt-2 text-3xl font-bold text-gray-900">
            {savedLocations.length}
            <span className="text-base font-medium text-gray-400">
              {limit === null ? " / Unlimited" : ` / ${limit}`}
            </span>
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5">
          <p className="text-sm text-gray-500">Weather risks detected</p>
          <p className="mt-2 text-3xl font-bold text-amber-600">
            {totalAlerts}
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5">
          <p className="text-sm text-gray-500">Subscription plan</p>
          <p className="mt-2 text-3xl font-bold capitalize text-gray-900">
            {plan || "—"}
          </p>
        </div>
      </div>

      <section className="rounded-xl border bg-white p-6">
        <div className="mb-4">
          <h2 className="text-lg font-bold text-gray-900">
            Manage monitored locations
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Add locations to receive independent weather forecasts and risk alerts.
            {limit === null
              ? " Your Enterprise plan has no location limit."
              : ` Your Professional plan supports up to ${limit} locations.`}
          </p>
        </div>

        <form onSubmit={addLocation} className="grid gap-4 md:grid-cols-4">
          <input
            value={locationName}
            onChange={(event) => setLocationName(event.target.value)}
            placeholder="Location name (e.g. Patna Warehouse)"
            maxLength={120}
            required
            disabled={adding || atLimit}
            className="rounded-lg border px-3 py-3 text-sm text-gray-900"
          />

          <input
            value={city}
            onChange={(event) => setCity(event.target.value)}
            placeholder="City"
            maxLength={80}
            required
            disabled={adding || atLimit}
            className="rounded-lg border px-3 py-3 text-sm text-gray-900"
          />

          <input
            value={state}
            onChange={(event) => setState(event.target.value)}
            placeholder="State"
            maxLength={80}
            required
            disabled={adding || atLimit}
            className="rounded-lg border px-3 py-3 text-sm text-gray-900"
          />

          <button
            type="submit"
            disabled={adding || atLimit || loading}
            className="rounded-lg bg-emerald-700 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {adding ? "Adding..." : "Add Location"}
          </button>
        </form>

        {atLimit && (
          <p className="mt-3 text-sm text-amber-700">
            You have reached your location limit. Remove a location before adding another.
          </p>
        )}

        <div className="mt-5 space-y-3">
          {savedLocations.map((location) => (
            <div
              key={location.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4"
            >
              <div>
                <p className="font-semibold text-gray-900">
                  {location.location_name}
                </p>
                <p className="text-sm text-gray-500">
                  {location.city}, {location.state}
                </p>
              </div>

              <button
                onClick={() => void removeLocation(location.id)}
                disabled={removingId === location.id || loading}
                className="rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
              >
                {removingId === location.id ? "Removing..." : "Remove"}
              </button>
            </div>
          ))}

          {!loading && savedLocations.length === 0 && (
            <p className="rounded-lg bg-gray-50 p-4 text-sm text-gray-500">
              No monitored locations yet. Add a location above to start monitoring.
            </p>
          )}
        </div>
      </section>

      <section>
        <div className="mb-4">
          <h2 className="text-xl font-bold text-gray-900">
            Weather conditions
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Current conditions and a 3-day forecast for your monitored locations.
          </p>
        </div>

        {loading ? (
          <p className="py-12 text-center text-gray-500">
            Loading weather information...
          </p>
        ) : locations.length === 0 ? (
          <div className="rounded-xl border border-dashed p-10 text-center">
            <h3 className="text-lg font-semibold text-gray-800">
              No weather forecasts available
            </h3>
            <p className="mt-2 text-sm text-gray-500">
              Add a monitored location to view its weather conditions.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {locations.map((location) => (
              <section
                key={location.locationId}
                className="space-y-4 rounded-2xl border bg-white p-6 shadow-sm"
              >
                <div>
                  <h3 className="text-lg font-bold text-gray-900">
                    {location.locationName}
                  </h3>
                  <p className="text-sm text-gray-500">
                    {location.city}, {location.state}
                  </p>
                </div>

                {location.error ? (
                  <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
                    {location.error}
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-4xl font-bold text-gray-900">
                          {location.temperature}°C
                        </p>
                        <p className="mt-1 text-sm text-gray-500">
                          {location.condition}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm text-gray-500">
                          Rain probability
                        </p>
                        <p className="text-2xl font-semibold text-blue-700">
                          {location.precipitationProbability}%
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      <div className="rounded-lg bg-gray-50 p-3">
                        <p className="text-xs text-gray-500">Humidity</p>
                        <p className="mt-1 font-semibold">
                          {location.humidity ?? "—"}%
                        </p>
                      </div>
                      <div className="rounded-lg bg-gray-50 p-3">
                        <p className="text-xs text-gray-500">Rainfall</p>
                        <p className="mt-1 font-semibold">
                          {location.precipitation} mm
                        </p>
                      </div>
                      <div className="rounded-lg bg-gray-50 p-3">
                        <p className="text-xs text-gray-500">Max wind</p>
                        <p className="mt-1 font-semibold">
                          {location.windSpeed} km/h
                        </p>
                      </div>
                    </div>

                    <div className="border-t pt-4">
                      <h4 className="font-semibold text-gray-800">
                        Weather risk alerts
                      </h4>

                      {!location.alerts?.length ? (
                        <p className="mt-2 text-sm text-emerald-700">
                          No significant weather risks detected by current thresholds.
                        </p>
                      ) : (
                        <ul className="mt-3 space-y-2">
                          {location.alerts.map((alert, index) => (
                            <li
                              key={index}
                              className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900"
                            >
                              {alert}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </>
                )}
              </section>
            ))}
          </div>
        )}
      </section>

      <p className="text-xs text-gray-400">
        Forecast data provided by Open-Meteo. Weather risk alerts are generated
        using forecast thresholds and are not official emergency warnings.
      </p>
    </main>
  );
}
