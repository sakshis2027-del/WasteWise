
"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type MonitoredLocation = {
  id: string;
  location_name: string;
  city: string;
  state: string;
};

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

export default function LogisticsWeatherPanel() {
  const [locations, setLocations] = useState<WeatherLocation[]>([]);
  const [monitored, setMonitored] = useState<MonitoredLocation[]>([]);
  const [plan, setPlan] = useState("");
  const [limit, setLimit] = useState<number | null>(0);

  const [locationName, setLocationName] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [removingId, setRemovingId] = useState("");

  const [expanded, setExpanded] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadWeather = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const locationResponse = await fetch("/api/weather/locations", {
        cache: "no-store",
      });

      const locationData = await locationResponse.json();

      if (!locationResponse.ok) {
        throw new Error(
          locationData.error || "Unable to load monitored locations."
        );
      }

      setMonitored(locationData.locations || []);
      setPlan(locationData.plan || "");
      setLimit(locationData.limit ?? null);

      const weatherResponse = await fetch("/api/weather", {
        cache: "no-store",
      });

      const weatherData = await weatherResponse.json();

      if (!weatherResponse.ok) {
        throw new Error(weatherData.error || "Unable to load weather.");
      }

      setLocations(weatherData.locations || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load weather."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadWeather();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadWeather]);

  async function addLocation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/weather/locations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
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
      setShowAddForm(false);
      setMessage("Location added successfully.");

      await loadWeather();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to add location."
      );
    } finally {
      setSaving(false);
    }
  }

  async function removeLocation(id: string) {
    setRemovingId(id);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/weather/locations", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to remove location.");
      }

      setMessage("Location removed successfully.");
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
        err instanceof Error
          ? err.message
          : "Unable to generate weather alerts."
      );
    } finally {
      setChecking(false);
    }
  }

  const totalAlerts = locations.reduce(
    (sum, location) => sum + (location.alerts?.length || 0),
    0
  );

  const canAdd =
    limit === null || monitored.length < limit;

  return (
    <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      <button
        type="button"
        onClick={() => setExpanded((value) => !value)}
        className="flex w-full flex-wrap items-center justify-between gap-4 p-5 text-left hover:bg-gray-50"
      >
        <div>
          <p className="text-sm font-semibold text-emerald-700">
            WASTEWISE WEATHER INTELLIGENCE
          </p>
          <h2 className="mt-1 text-xl font-bold text-gray-900">
            Weather Conditions & Alerts
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Monitor weather risks before planning collections and transport.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {!loading && (
            <span className="rounded-full bg-gray-100 px-3 py-1 text-sm font-medium text-gray-700">
              {monitored.length} location(s)
            </span>
          )}
          <span className="text-xl text-gray-500">
            {expanded ? "−" : "+"}
          </span>
        </div>
      </button>

      {expanded && (
        <div className="space-y-5 border-t border-gray-100 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm text-gray-600">
                Subscription:{" "}
                <strong className="capitalize text-gray-900">
                  {plan || "Loading"}
                </strong>
              </p>
              <p className="mt-1 text-sm text-gray-600">
                Monitored locations:{" "}
                <strong className="text-gray-900">
                  {monitored.length}
                  {limit === null ? " / Unlimited" : ` / ${limit}`}
                </strong>
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm((value) => !value)}
                disabled={!canAdd || loading}
                className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {showAddForm ? "Cancel" : "+ Add Location"}
              </button>

              <button
                type="button"
                onClick={() => void loadWeather()}
                disabled={loading || checking || saving}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Refresh
              </button>

              <button
                type="button"
                onClick={() => void generateAlerts()}
                disabled={loading || checking || monitored.length === 0}
                className="rounded-lg border border-emerald-700 px-3 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
              >
                {checking ? "Checking..." : "Check Weather Risks"}
              </button>
            </div>
          </div>

          {showAddForm && (
            <form
              onSubmit={addLocation}
              className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4"
            >
              <div>
                <h3 className="font-semibold text-gray-900">
                  Add Monitored Location
                </h3>
                <p className="mt-1 text-sm text-gray-600">
                  Enter a name and its city and state in India.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Location Name
                  </label>
                  <input
                    required
                    maxLength={120}
                    value={locationName}
                    onChange={(e) => setLocationName(e.target.value)}
                    placeholder="e.g. Patna Warehouse"
                    className="w-full rounded-lg border border-gray-300 bg-white p-3 text-sm text-gray-900 outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    City
                  </label>
                  <input
                    required
                    maxLength={80}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Patna"
                    className="w-full rounded-lg border border-gray-300 bg-white p-3 text-sm text-gray-900 outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    State
                  </label>
                  <input
                    required
                    maxLength={80}
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    placeholder="e.g. Bihar"
                    className="w-full rounded-lg border border-gray-300 bg-white p-3 text-sm text-gray-900 outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {saving ? "Adding..." : "Save Location"}
              </button>
            </form>
          )}

          {error && (
            <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {message && (
            <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
              {message}
            </div>
          )}

          {limit !== null && !canAdd && (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
              You have reached your Professional plan limit of 5 locations.
              Remove a location to add another.
            </p>
          )}

          <div>
            <h3 className="mb-3 font-semibold text-gray-900">
              Your Monitored Locations
            </h3>

            {loading ? (
              <p className="py-6 text-center text-sm text-gray-500">
                Loading locations...
              </p>
            ) : monitored.length === 0 ? (
              <p className="rounded-lg border border-dashed p-5 text-center text-sm text-gray-500">
                No locations added yet. Use Add Location to start monitoring
                weather conditions.
              </p>
            ) : (
              <div className="space-y-2">
                {monitored.map((location) => (
                  <div
                    key={location.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-200 p-3"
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
                      type="button"
                      onClick={() => void removeLocation(location.id)}
                      disabled={removingId === location.id || saving}
                      className="rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                    >
                      {removingId === location.id ? "Removing..." : "Remove"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-gray-50 p-4">
              <p className="text-sm text-gray-500">Monitored locations</p>
              <p className="mt-1 text-2xl font-bold text-gray-900">
                {monitored.length}
              </p>
            </div>

            <div className="rounded-lg bg-gray-50 p-4">
              <p className="text-sm text-gray-500">Weather risks detected</p>
              <p className="mt-1 text-2xl font-bold text-amber-600">
                {totalAlerts}
              </p>
            </div>

            <div className="rounded-lg bg-gray-50 p-4">
              <p className="text-sm text-gray-500">Forecast period</p>
              <p className="mt-1 text-2xl font-bold text-gray-900">
                3 days
              </p>
            </div>
          </div>

          {loading ? (
            <p className="py-6 text-center text-sm text-gray-500">
              Loading weather forecasts...
            </p>
          ) : locations.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2">
              {locations.map((location) => (
                <article
                  key={location.locationId}
                  className="rounded-xl border border-gray-200 p-4"
                >
                  <h3 className="font-bold text-gray-900">
                    {location.locationName}
                  </h3>
                  <p className="text-sm text-gray-500">
                    {location.city}, {location.state}
                  </p>

                  {location.error ? (
                    <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                      {location.error}
                    </p>
                  ) : (
                    <>
                      <div className="mt-4 flex items-center justify-between">
                        <div>
                          <p className="text-3xl font-bold text-gray-900">
                            {location.temperature}°C
                          </p>
                          <p className="text-sm text-gray-500">
                            {location.condition}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs text-gray-500">
                            Rain probability
                          </p>
                          <p className="text-2xl font-semibold text-blue-700">
                            {location.precipitationProbability}%
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 grid grid-cols-3 gap-2">
                        <div className="rounded-lg bg-gray-50 p-2">
                          <p className="text-xs text-gray-500">Humidity</p>
                          <p className="mt-1 text-sm font-semibold">
                            {location.humidity ?? "—"}%
                          </p>
                        </div>
                        <div className="rounded-lg bg-gray-50 p-2">
                          <p className="text-xs text-gray-500">Rainfall</p>
                          <p className="mt-1 text-sm font-semibold">
                            {location.precipitation} mm
                          </p>
                        </div>
                        <div className="rounded-lg bg-gray-50 p-2">
                          <p className="text-xs text-gray-500">Max wind</p>
                          <p className="mt-1 text-sm font-semibold">
                            {location.windSpeed} km/h
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 border-t border-gray-100 pt-3">
                        <p className="text-sm font-semibold text-gray-800">
                          Weather risks
                        </p>

                        {!location.alerts?.length ? (
                          <p className="mt-2 text-sm text-emerald-700">
                            No significant risks detected.
                          </p>
                        ) : (
                          <ul className="mt-2 space-y-2">
                            {location.alerts.map((alert, index) => (
                              <li
                                key={`${location.locationId}-alert-${index}`}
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
                </article>
              ))}
            </div>
          ) : (
            <p className="rounded-lg border border-dashed p-5 text-center text-sm text-gray-500">
              Add a monitored location to see its weather forecast here.
            </p>
          )}

          <p className="text-xs text-gray-400">
            Forecast data provided by Open-Meteo. Weather risk alerts are
            generated using forecast thresholds and are not official
            emergency warnings.
          </p>
        </div>
      )}
    </section>
  );
}
