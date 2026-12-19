
import { NextResponse } from "next/server";
import { autocomplete } from "@novaedgedigitallabs/citykit";
import { createClient } from "@/lib/supabase-server";
import { hasFeature } from "@/lib/subscription";

type CityLocation = {
  city: string;
  state: string;
  lat: number;
  lng: number;
};

function isValidLocation(location: unknown): location is CityLocation {
  if (!location || typeof location !== "object") return false;

  const value = location as Record<string, unknown>;

  return (
    typeof value.city === "string" &&
    typeof value.state === "string" &&
    Number.isFinite(value.lat) &&
    Number.isFinite(value.lng) &&
    Math.abs(value.lat as number) <= 90 &&
    Math.abs(value.lng as number) <= 180
  );
}

async function getRoadRoute(
  locations: CityLocation[],
  optimize: boolean
) {
  const coordinates = locations
    .map((location) => `${location.lng},${location.lat}`)
    .join(";");

  const service = optimize ? "trip" : "route";

  const parameters = optimize
    ? "source=first&destination=last&roundtrip=false&overview=full&geometries=geojson"
    : "overview=full&geometries=geojson";

  const routeUrl =
    `https://router.project-osrm.org/${service}/v1/driving/` +
    `${coordinates}?${parameters}`;

  const response = await fetch(routeUrl, {
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(25000),
  });

  if (!response.ok) {
    throw new Error(
      `Road-routing service returned HTTP ${response.status}.`
    );
  }

  const data = await response.json();

  if (
    data.code !== "Ok" ||
    !data.trips?.length && optimize ||
    !data.routes?.length && !optimize
  ) {
    throw new Error(
      data.message ||
        "No road route could be found between the selected locations."
    );
  }

  const route = optimize ? data.trips[0] : data.routes[0];

  let optimizedStops: CityLocation[] = [];

  if (optimize) {
    const waypoints = data.waypoints || [];

    if (waypoints.length !== locations.length) {
      throw new Error("The routing service returned an incomplete stop sequence.");
    }

    optimizedStops = waypoints
      .map((waypoint: { waypoint_index: number }, inputIndex: number) => ({
        waypointIndex: waypoint.waypoint_index,
        location: locations[inputIndex],
        inputIndex,
      }))
      .filter(
        (item: { inputIndex: number }) =>
          item.inputIndex !== 0 &&
          item.inputIndex !== locations.length - 1
      )
      .sort(
        (
          a: { waypointIndex: number },
          b: { waypointIndex: number }
        ) => a.waypointIndex - b.waypointIndex
      )
      .map(
        (item: { location: CityLocation }) => item.location
      );
  }

  return {
    origin: locations[0],
    destination: locations[locations.length - 1],
    stops: optimizedStops,
    geometry: route.geometry,
    distanceKm: Number((route.distance / 1000).toFixed(1)),
    durationMinutes: Math.round(route.duration / 60),
    optimized: optimize,
  };
}

export async function GET(request: Request) {
  try {
    const query =
      new URL(request.url).searchParams.get("q")?.trim() || "";

    if (query.length < 2) {
      return NextResponse.json({ results: [] });
    }

    const matches = autocomplete(query, {
      country: "IN",
      limit: 10,
      minChars: 2,
    });

    const results = matches.map((city) => ({
      city: city.city,
      state: city.admin_name || "India",
      lat: Number(city.lat),
      lng: Number(city.lng),
    }));

    return NextResponse.json({ results });
  } catch (error) {
    console.error("City search error:", error);

    return NextResponse.json(
      { error: "Unable to search locations." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const origin = body.origin as unknown;
    const destination = body.destination as unknown;
    const stops = body.stops;
    const optimize = body.optimize === true;

    if (
      !isValidLocation(origin) ||
      !isValidLocation(destination)
    ) {
      return NextResponse.json(
        { error: "Please select valid origin and destination cities." },
        { status: 400 }
      );
    }

    if (!optimize) {
      const result = await getRoadRoute(
        [origin, destination],
        false
      );

      return NextResponse.json(result);
    }

    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please sign in to use advanced route optimisation." },
        { status: 401 }
      );
    }

    const enabled = await hasFeature("advanced_logistics");

    if (!enabled) {
      return NextResponse.json(
        {
          error:
            "Multi-stop route optimisation requires the Professional or Enterprise plan.",
        },
        { status: 403 }
      );
    }

    if (!Array.isArray(stops) || stops.length < 1 || stops.length > 5) {
      return NextResponse.json(
        { error: "Please provide between one and five intermediate stops." },
        { status: 400 }
      );
    }

    if (!stops.every(isValidLocation)) {
      return NextResponse.json(
        { error: "One or more intermediate locations are invalid." },
        { status: 400 }
      );
    }

    const locations: CityLocation[] = [
      origin,
      ...stops,
      destination,
    ];

    const result = await getRoadRoute(locations, true);

    return NextResponse.json(result);
  } catch (error) {
    console.error("Route calculation error:", error);

    const message =
      error instanceof Error
        ? error.message
        : "Unable to calculate the route.";

    return NextResponse.json(
      { error: message },
      { status: 502 }
    );
  }
}
