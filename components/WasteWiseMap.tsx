
"use client";

import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";

type CityLocation = {
  city: string;
  state: string;
  lat: number;
  lng: number;
};

type Props = {
  origin: CityLocation;
  destination: CityLocation;
  stops?: CityLocation[];
  optimize?: boolean;
  originLabel: string;
  destinationLabel: string;
};

type RouteResult = {
  origin: CityLocation;
  destination: CityLocation;
  stops?: CityLocation[];
  geometry: {
    type: "LineString";
    coordinates: [number, number][];
  };
  distanceKm: number;
  durationMinutes: number;
  optimized?: boolean;
};

function formatDuration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  if (hours > 0 && remainingMinutes > 0) {
    return `${hours} hr ${remainingMinutes} min`;
  }

  if (hours > 0) {
    return `${hours} hr`;
  }

  return `${remainingMinutes} min`;
}

export default function WasteWiseMap({
  origin,
  destination,
  stops = [],
  optimize = false,
  originLabel,
  destinationLabel,
}: Props) {
  const mapElement = useRef<HTMLDivElement>(null);

  const [routeResult, setRouteResult] = useState<RouteResult | null>(null);
  const [message, setMessage] = useState("Calculating route...");

  useEffect(() => {
    let cancelled = false;

    async function calculateRoute() {
      setRouteResult(null);
      setMessage(
        optimize
          ? "Optimising multi-stop route..."
          : "Calculating route..."
      );

      try {
        const response = await fetch("/api/logistics/route", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            origin,
            destination,
            stops,
            optimize,
          }),
          signal: AbortSignal.timeout(30000),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Route calculation failed.");
        }

        if (cancelled) return;

        setRouteResult(data);
        setMessage(
          optimize
            ? "Multi-stop route optimised successfully."
            : "Road route calculated successfully."
        );
      } catch (error) {
        if (!cancelled) {
          setMessage(
            error instanceof Error
              ? error.message
              : "Unable to calculate the route."
          );
        }
      }
    }

    calculateRoute();

    return () => {
      cancelled = true;
    };
  }, [origin, destination, stops, optimize]);

  useEffect(() => {
    if (!mapElement.current || !routeResult) return;

    let cancelled = false;
    let map: import("leaflet").Map | undefined;

    async function displayMap() {
      const L = (await import("leaflet")).default;

      if (cancelled || !mapElement.current) return;

      map = L.map(mapElement.current);

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);

      const start = L.latLng(
        routeResult!.origin.lat,
        routeResult!.origin.lng
      );

      const end = L.latLng(
        routeResult!.destination.lat,
        routeResult!.destination.lng
      );

      L.circleMarker(start, {
        radius: 9,
        color: "#047857",
        fillColor: "#10b981",
        fillOpacity: 1,
        weight: 2,
      })
        .addTo(map)
        .bindPopup(originLabel);

      L.circleMarker(end, {
        radius: 9,
        color: "#1d4ed8",
        fillColor: "#3b82f6",
        fillOpacity: 1,
        weight: 2,
      })
        .addTo(map)
        .bindPopup(destinationLabel);

      const orderedStops = routeResult!.stops || [];

      orderedStops.forEach((stop, index) => {
        L.circleMarker([stop.lat, stop.lng], {
          radius: 7,
          color: "#92400e",
          fillColor: "#f59e0b",
          fillOpacity: 1,
          weight: 2,
        })
          .addTo(map!)
          .bindPopup(
            `Stop ${index + 1}: ${stop.city}, ${stop.state}`
          );
      });

      const coordinates = routeResult!.geometry.coordinates.map(
        ([lng, lat]) => [lat, lng] as [number, number]
      );

      const line = L.polyline(coordinates, {
        color: "#059669",
        weight: 5,
      }).addTo(map);

      map.fitBounds(line.getBounds(), {
        padding: [35, 35],
      });
    }

    displayMap().catch((error) => {
      if (!cancelled) {
        setMessage(
          error instanceof Error
            ? error.message
            : "Unable to display map."
        );
      }
    });

    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [routeResult, originLabel, destinationLabel]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3 text-sm text-gray-600">
        <span>
          📍 {originLabel}: {origin.city}, {origin.state}
        </span>
        {routeResult?.stops?.map((stop, index) => (
          <span key={`${stop.city}-${index}`}>
            📍 Stop {index + 1}: {stop.city}, {stop.state}
          </span>
        ))}
        <span>
          📍 {destinationLabel}: {destination.city}, {destination.state}
        </span>
      </div>

      <div
        ref={mapElement}
        className="h-[350px] w-full rounded-xl border border-gray-200"
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-emerald-50 p-4">
          <p className="text-sm text-gray-600">
            Estimated road distance
          </p>
          <p className="text-2xl font-bold text-emerald-800">
            {routeResult ? `${routeResult.distanceKm} km` : "—"}
          </p>
        </div>

        <div className="rounded-xl bg-blue-50 p-4">
          <p className="text-sm text-gray-600">
            Estimated driving time
          </p>
          <p className="text-2xl font-bold text-blue-800">
            {routeResult
              ? formatDuration(routeResult.durationMinutes)
              : "—"}
          </p>
        </div>
      </div>

      {routeResult?.optimized && (
        <div className="rounded-xl bg-amber-50 p-4">
          <p className="font-semibold text-amber-900">
            Optimised stop sequence
          </p>
          <ol className="mt-2 list-inside list-decimal space-y-1 text-sm text-amber-900">
            {routeResult.stops?.map((stop, index) => (
              <li key={`${stop.city}-${index}`}>
                {stop.city}, {stop.state}
              </li>
            ))}
          </ol>
        </div>
      )}

      <p className="text-xs text-gray-600">{message}</p>
      <p className="text-xs text-gray-400">
        Route estimates are based on available road-network data and
        may differ from actual driving conditions.
      </p>
    </div>
  );
}
