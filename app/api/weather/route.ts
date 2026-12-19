
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server";

type MonitoredLocation = {
  id: string;
  location_name: string;
  city: string;
  state: string;
  business_id: string | null;
};

type WeatherResult = {
  locationId: string;
  locationName: string;
  city: string;
  state: string;
  temperature: number;
  humidity: number | null;
  precipitationProbability: number;
  precipitation: number;
  windSpeed: number;
  weatherCode: number;
  condition: string;
  alerts: string[];
};

function describeWeather(code: number): string {
  if (code === 0) return "Clear sky";
  if ([1, 2].includes(code)) return "Mainly clear / partly cloudy";
  if (code === 3) return "Overcast";
  if ([45, 48].includes(code)) return "Fog";
  if ([51, 53, 55, 56, 57].includes(code)) return "Drizzle";
  if ([61, 63, 65, 66, 67].includes(code)) return "Rain";
  if ([71, 73, 75, 77].includes(code)) return "Snow";
  if ([80, 81, 82].includes(code)) return "Rain showers";
  if ([85, 86].includes(code)) return "Snow showers";
  if ([95, 96, 99].includes(code)) return "Thunderstorm";
  return "Variable conditions";
}

async function getWeather(
  locationInfo: MonitoredLocation
): Promise<WeatherResult> {
  const geoResponse = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      locationInfo.city
    )}&count=10&language=en&format=json`,
    { cache: "no-store" }
  );

  if (!geoResponse.ok) {
    throw new Error(`Could not locate ${locationInfo.city}.`);
  }

  const geoData = await geoResponse.json();
  const locations = geoData.results || [];

  const location =
    locations.find(
      (item: { name: string; admin1?: string; country?: string }) =>
        item.name.toLowerCase() === locationInfo.city.toLowerCase() &&
        (!item.admin1 ||
          item.admin1.toLowerCase() === locationInfo.state.toLowerCase()) &&
        (!item.country || item.country === "India")
    ) ||
    locations.find(
      (item: { name: string; country?: string }) =>
        item.name.toLowerCase() === locationInfo.city.toLowerCase() &&
        item.country === "India"
    );

  if (!location) {
    throw new Error(
      `Weather location not found for ${locationInfo.city}, ${locationInfo.state}.`
    );
  }

  const weatherResponse = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${location.latitude}&longitude=${location.longitude}&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m&daily=temperature_2m_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,weather_code&forecast_days=3&timezone=auto`,
    { cache: "no-store" }
  );

  if (!weatherResponse.ok) {
    throw new Error(`Weather forecast unavailable for ${locationInfo.city}.`);
  }

  const data = await weatherResponse.json();

  const temperature = Number(data.current.temperature_2m);
  const humidity = Number(data.current.relative_humidity_2m);
  const precipitation = Number(data.daily.precipitation_sum?.[0] ?? 0);
  const precipitationProbability = Number(
    data.daily.precipitation_probability_max?.[0] ?? 0
  );
  const windSpeed = Number(data.daily.wind_speed_10m_max?.[0] ?? 0);
  const weatherCode = Number(data.current.weather_code);

  const alerts: string[] = [];

  if (precipitationProbability >= 70 && precipitation >= 15) {
    alerts.push(
      "Heavy rain risk: protect stored materials and review transport schedules."
    );
  } else if (precipitationProbability >= 60) {
    alerts.push(
      "Rain likely: consider covering outdoor materials and checking collection schedules."
    );
  }

  if (temperature >= 40) {
    alerts.push(
      "Extreme heat risk: protect heat-sensitive materials and plan outdoor work carefully."
    );
  }

  if (windSpeed >= 50) {
    alerts.push(
      "Strong wind risk: secure lightweight and outdoor stored materials."
    );
  }

  if ([95, 96, 99].includes(weatherCode)) {
    alerts.push(
      "Thunderstorm conditions detected: review outdoor operations and transport plans."
    );
  }

  return {
    locationId: locationInfo.id,
    locationName: locationInfo.location_name,
    city: locationInfo.city,
    state: locationInfo.state,
    temperature,
    humidity: Number.isFinite(humidity) ? humidity : null,
    precipitationProbability,
    precipitation,
    windSpeed,
    weatherCode,
    condition: describeWeather(weatherCode),
    alerts,
  };
}

async function getUserAndLocations() {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      supabase,
      user: null,
      locations: [] as MonitoredLocation[],
      error: "Please log in.",
    };
  }

  const { data: businesses, error: businessError } = await supabase
    .from("businesses")
    .select("id")
    .eq("owner_user_id", user.id);

  if (businessError) {
    throw new Error(businessError.message);
  }

  let eligiblePlan = false;

  for (const business of businesses || []) {
    const { data: subscription } = await supabase
      .from("business_subscriptions")
      .select("plan_id, status, starts_at, ends_at")
      .eq("business_id", business.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const now = new Date();

    const valid =
      subscription &&
      ["active", "trialing"].includes(subscription.status) &&
      (!subscription.starts_at ||
        new Date(subscription.starts_at) <= now) &&
      (!subscription.ends_at ||
        new Date(subscription.ends_at) > now) &&
      ["professional", "enterprise"].includes(subscription.plan_id);

    if (!valid) continue;

    const { data: feature } = await supabase
      .from("plan_features")
      .select("is_enabled")
      .eq("plan_id", subscription.plan_id)
      .eq("feature_key", "weather_alerts")
      .maybeSingle();

    if (feature?.is_enabled === true) {
      eligiblePlan = true;
      break;
    }
  }

  if (!eligiblePlan) {
    return {
      supabase,
      user,
      locations: [] as MonitoredLocation[],
      error:
        "Weather Alerts require an active Professional or Enterprise subscription.",
    };
  }

  const { data: locations, error: locationError } = await supabase
    .from("weather_monitored_locations")
    .select("id, location_name, city, state, business_id")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });

  if (locationError) {
    throw new Error(locationError.message);
  }

  return {
    supabase,
    user,
    locations: (locations || []) as MonitoredLocation[],
    error: null,
  };
}

export async function GET() {
  try {
    const result = await getUserAndLocations();

    if (!result.user) {
      return NextResponse.json(
        { error: result.error },
        { status: 401 }
      );
    }

    if (result.error) {
      return NextResponse.json(
        { error: result.error, locations: [] },
        { status: 403 }
      );
    }

    const results = await Promise.all(
      result.locations.map(async (location) => {
        try {
          return await getWeather(location);
        } catch (error) {
          return {
            locationId: location.id,
            locationName: location.location_name,
            city: location.city,
            state: location.state,
            error:
              error instanceof Error
                ? error.message
                : "Weather information unavailable.",
          };
        }
      })
    );

    return NextResponse.json({ locations: results });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not retrieve weather information.",
      },
      { status: 500 }
    );
  }
}

export async function POST() {
  try {
    const result = await getUserAndLocations();

    if (!result.user) {
      return NextResponse.json(
        { error: result.error },
        { status: 401 }
      );
    }

    if (result.error) {
      return NextResponse.json(
        { error: result.error },
        { status: 403 }
      );
    }

    if (result.locations.length === 0) {
      return NextResponse.json(
        { error: "Add a monitored location before checking weather alerts." },
        { status: 400 }
      );
    }

    const results = await Promise.all(
      result.locations.map(async (location) => {
        try {
          const weather = await getWeather(location);
          let created = 0;

          for (const alert of weather.alerts) {
            const title = `Weather Alert - ${location.location_name}`;
            const message = `${location.city}: ${alert}`;

            const since = new Date(
              Date.now() - 24 * 60 * 60 * 1000
            ).toISOString();

            const { data: existing, error: checkError } =
              await result.supabase
                .from("notifications")
                .select("id")
                .eq("user_id", result.user!.id)
                .eq("notification_type", "weather")
                .eq("title", title)
                .eq("message", message)
                .gte("created_at", since)
                .limit(1);

            if (checkError) throw new Error(checkError.message);
            if (existing && existing.length > 0) continue;

            const { error: insertError } = await result.supabase
              .from("notifications")
              .insert({
                user_id: result.user!.id,
                title,
                message,
                notification_type: "weather",
                is_read: false,
              });

            if (insertError) throw new Error(insertError.message);
            created++;
          }

          return {
            location: location.location_name,
            alertsFound: weather.alerts.length,
            notificationsCreated: created,
          };
        } catch (error) {
          return {
            location: location.location_name,
            error:
              error instanceof Error
                ? error.message
                : "Could not generate weather alerts.",
          };
        }
      })
    );

    return NextResponse.json({
      success: true,
      results,
      message: "Weather alert check completed.",
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not generate weather alerts.",
      },
      { status: 500 }
    );
  }
}
