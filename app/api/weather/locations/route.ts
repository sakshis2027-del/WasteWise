
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server";

type Business = {
  id: string;
  business_name: string;
  city: string;
  state: string;
};

type WeatherPlan = {
  plan: "professional" | "enterprise";
  limit: number | null;
};

async function getWeatherPlan(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string
): Promise<WeatherPlan | null> {
  const { data: businesses, error } = await supabase
    .from("businesses")
    .select("id")
    .eq("owner_user_id", userId);

  if (error) throw new Error(error.message);

  let professional = false;
  let enterprise = false;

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
        new Date(subscription.ends_at) > now);

    if (!valid) continue;

    const plan = subscription.plan_id;

    if (plan !== "professional" && plan !== "enterprise") continue;

    const { data: feature } = await supabase
      .from("plan_features")
      .select("is_enabled")
      .eq("plan_id", plan)
      .eq("feature_key", "weather_alerts")
      .maybeSingle();

    if (feature?.is_enabled !== true) continue;

    if (plan === "enterprise") enterprise = true;
    if (plan === "professional") professional = true;
  }

  if (enterprise) {
    return { plan: "enterprise", limit: null };
  }

  if (professional) {
    return { plan: "professional", limit: 5 };
  }

  return null;
}

async function getEligibleBusinesses(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string
): Promise<Business[]> {
  const { data: businesses, error } = await supabase
    .from("businesses")
    .select("id, business_name, city, state")
    .eq("owner_user_id", userId)
    .not("city", "is", null)
    .not("state", "is", null);

  if (error) throw new Error(error.message);

  const eligible: Business[] = [];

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
        new Date(subscription.ends_at) > now);

    if (!valid) continue;

    const { data: feature } = await supabase
      .from("plan_features")
      .select("is_enabled")
      .eq("plan_id", subscription.plan_id)
      .eq("feature_key", "weather_alerts")
      .maybeSingle();

    if (feature?.is_enabled === true) {
      eligible.push(business as Business);
    }
  }

  return eligible;
}

async function authenticate() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return {
      supabase,
      user: null,
    };
  }

  return { supabase, user };
}

export async function GET() {
  try {
    const { supabase, user } = await authenticate();

    if (!user) {
      return NextResponse.json(
        { error: "Please log in." },
        { status: 401 }
      );
    }

    const access = await getWeatherPlan(supabase, user.id);

    if (!access) {
      return NextResponse.json(
        {
          error:
            "Weather Alerts require an active Professional or Enterprise subscription.",
          locations: [],
          plan: null,
          limit: 0,
        },
        { status: 403 }
      );
    }

    let { data: locations, error } = await supabase
      .from("weather_monitored_locations")
      .select("id, location_name, city, state, business_id, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true });

    if (error) throw new Error(error.message);

    // Import existing business locations only on the first setup.
    if (!locations || locations.length === 0) {
      const businesses = await getEligibleBusinesses(supabase, user.id);
      const initialLocations =
        access.limit === null
          ? businesses
          : businesses.slice(0, access.limit);

      if (initialLocations.length > 0) {
        const { error: insertError } = await supabase
          .from("weather_monitored_locations")
          .insert(
            initialLocations.map((business) => ({
              user_id: user.id,
              business_id: business.id,
              location_name: business.business_name,
              city: business.city,
              state: business.state,
            }))
          );

        if (insertError) throw new Error(insertError.message);

        const result = await supabase
          .from("weather_monitored_locations")
          .select("id, location_name, city, state, business_id, created_at")
          .eq("user_id", user.id)
          .order("created_at", { ascending: true });

        if (result.error) throw new Error(result.error.message);
        locations = result.data || [];
      }
    }

    return NextResponse.json({
      locations: locations || [],
      plan: access.plan,
      limit: access.limit,
      remaining:
        access.limit === null
          ? null
          : Math.max(0, access.limit - (locations || []).length),
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not load monitored locations.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await authenticate();

    if (!user) {
      return NextResponse.json(
        { error: "Please log in." },
        { status: 401 }
      );
    }

    const access = await getWeatherPlan(supabase, user.id);

    if (!access) {
      return NextResponse.json(
        { error: "An active eligible subscription is required." },
        { status: 403 }
      );
    }

    const body = await request.json();

    const locationName =
      typeof body.locationName === "string"
        ? body.locationName.trim()
        : "";

    const city =
      typeof body.city === "string" ? body.city.trim() : "";

    const state =
      typeof body.state === "string" ? body.state.trim() : "";

    if (
      !locationName ||
      !city ||
      !state ||
      locationName.length > 120 ||
      city.length > 80 ||
      state.length > 80
    ) {
      return NextResponse.json(
        {
          error:
            "Enter a location name, city and state. Please keep within the allowed character limits.",
        },
        { status: 400 }
      );
    }

    const { count, error: countError } = await supabase
      .from("weather_monitored_locations")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id);

    if (countError) throw new Error(countError.message);

    if (access.limit !== null && (count || 0) >= access.limit) {
      return NextResponse.json(
        {
          error:
            "You have reached the Professional plan limit of 5 monitored weather locations. Remove a location before adding another.",
        },
        { status: 403 }
      );
    }

    const { data: location, error: insertError } = await supabase
      .from("weather_monitored_locations")
      .insert({
        user_id: user.id,
        business_id: null,
        location_name: locationName,
        city,
        state,
      })
      .select("id, location_name, city, state, business_id, created_at")
      .single();

    if (insertError) {
      if (insertError.code === "23505") {
        return NextResponse.json(
          { error: "This monitored location has already been added." },
          { status: 409 }
        );
      }

      throw new Error(insertError.message);
    }

    return NextResponse.json({
      success: true,
      location,
      message: "Weather location added successfully.",
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not add weather location.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { supabase, user } = await authenticate();

    if (!user) {
      return NextResponse.json(
        { error: "Please log in." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const id = typeof body.id === "string" ? body.id : "";

    if (!id) {
      return NextResponse.json(
        { error: "A location ID is required." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("weather_monitored_locations")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id)
      .select("id")
      .maybeSingle();

    if (error) throw new Error(error.message);

    if (!data) {
      return NextResponse.json(
        { error: "Location not found or already removed." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Weather location removed successfully.",
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not remove weather location.",
      },
      { status: 500 }
    );
  }
}
