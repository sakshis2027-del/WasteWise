
import "server-only";

import { createClient } from "@/lib/supabase-server";

export type PlanName = "free" | "professional" | "enterprise";

export type FeatureKey =
  | "marketplace"
  | "basic_transactions"
  | "basic_maps"
  | "in_app_notifications"
  | "basic_analytics"
  | "advanced_analytics"
  | "download_reports"
  | "ai_insights"
  | "ai_pricing"
  | "weather_alerts"
  | "advanced_logistics"
  | "multi_location"
  | "predictive_analytics"
  | "workflow_automation";

export type SubscriptionAccess = {
  plan: PlanName;
  planName: string;
  features: Record<string, boolean>;
};

export async function getSubscriptionAccess(): Promise<SubscriptionAccess> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      plan: "free",
      planName: "Free",
      features: {},
    };
  }

  const { data: business } = await supabase
    .from("businesses")
    .select("id")
    .eq("owner_user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!business) {
    return {
      plan: "free",
      planName: "Free",
      features: {},
    };
  }

  const { data: subscription } = await supabase
    .from("business_subscriptions")
    .select("plan_id, status, starts_at, ends_at")
    .eq("business_id", business.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const now = new Date();

  const validSubscription =
    subscription &&
    ["active", "trialing"].includes(subscription.status) &&
    (!subscription.starts_at ||
      new Date(subscription.starts_at) <= now) &&
    (!subscription.ends_at ||
      new Date(subscription.ends_at) > now);

  const plan = (
    validSubscription ? subscription.plan_id : "free"
  ) as PlanName;

  const { data: featureRows } = await supabase
    .from("plan_features")
    .select("feature_key, is_enabled")
    .eq("plan_id", plan);

  const features: Record<string, boolean> = {};

  (featureRows || []).forEach((feature) => {
    features[feature.feature_key] = feature.is_enabled === true;
  });

  return {
    plan,
    planName:
      plan === "enterprise"
        ? "Enterprise"
        : plan === "professional"
          ? "Professional"
          : "Free",
    features,
  };
}

export async function hasFeature(
  featureKey: FeatureKey
): Promise<boolean> {
  const access = await getSubscriptionAccess();
  return access.features[featureKey] === true;
}
