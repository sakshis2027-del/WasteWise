
import "server-only";
import { createClient } from "@/lib/supabase-server";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

export type WeatherBusiness = {
  id: string;
  business_name: string;
  city: string;
  state: string;
};

export type WeatherPlan = {
  plan: "professional" | "enterprise";
  limit: number | null;
  eligibleBusinesses: WeatherBusiness[];
};

export async function getWeatherPlan(
  supabase: SupabaseClient,
  userId: string
): Promise<WeatherPlan | null> {
  const { data: businesses, error } = await supabase
    .from("businesses")
    .select("id, business_name, city, state")
    .eq("owner_user_id", userId);

  if (error) throw new Error(error.message);

  let hasProfessional = false;
  let hasEnterprise = false;
  const eligibleBusinesses: WeatherBusiness[] = [];

  for (const business of businesses || []) {
    const { data: subscription, error: subscriptionError } = await supabase
      .from("business_subscriptions")
      .select("plan_id, status, starts_at, ends_at")
      .eq("business_id", business.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (subscriptionError) throw new Error(subscriptionError.message);
    if (!subscription) continue;

    const now = new Date();
    const valid =
      ["active", "trialing"].includes(subscription.status) &&
      (!subscription.starts_at ||
        new Date(subscription.starts_at) <= now) &&
      (!subscription.ends_at ||
        new Date(subscription.ends_at) > now);

    if (!valid) continue;

    const planId = String(subscription.plan_id).toLowerCase();

    if (planId !== "professional" && planId !== "enterprise") continue;

    const { data: feature, error: featureError } = await supabase
      .from("plan_features")
      .select("is_enabled")
      .eq("plan_id", planId)
      .eq("feature_key", "weather_alerts")
      .maybeSingle();

    if (featureError) throw new Error(featureError.message);
    if (feature?.is_enabled !== true) continue;

    if (planId === "enterprise") hasEnterprise = true;
    if (planId === "professional") hasProfessional = true;

    if (business.city && business.state) {
      eligibleBusinesses.push(business as WeatherBusiness);
    }
  }

  if (hasEnterprise) {
    return {
      plan: "enterprise",
      limit: null,
      eligibleBusinesses,
    };
  }

  if (hasProfessional) {
    return {
      plan: "professional",
      limit: 5,
      eligibleBusinesses,
    };
  }

  return null;
}
