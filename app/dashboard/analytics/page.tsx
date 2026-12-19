
import { connection } from "next/server";
import { createClient } from "@/lib/supabase-server";
import AnalyticsClient from "./AnalyticsClient";

export const instant = false;

type AnalyticsPageProps = {
  searchParams: Promise<{
    business_id?: string;
  }>;
};

export default async function AnalyticsPage({
  searchParams,
}: AnalyticsPageProps) {
  await connection();

  const params = await searchParams;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <AnalyticsClient
        businessId=""
        canDownloadReports={false}
        canViewAdvancedAnalytics={false}
        canViewPredictiveAnalytics={false}
      />
    );
  }

  const { data: businesses } = await supabase
    .from("businesses")
    .select("id")
    .eq("owner_user_id", user.id)
    .order("created_at", { ascending: true });

  const selectedBusiness =
    businesses?.find((business) => business.id === params.business_id) ||
    businesses?.[0];

  if (!selectedBusiness) {
    return (
      <AnalyticsClient
        businessId=""
        canDownloadReports={false}
        canViewAdvancedAnalytics={false}
        canViewPredictiveAnalytics={false}
      />
    );
  }

  const { data: subscription } = await supabase
    .from("business_subscriptions")
    .select("plan_id, status, starts_at, ends_at")
    .eq("business_id", selectedBusiness.id)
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

  const plan = validSubscription ? subscription.plan_id : "free";

  const { data: featureRows } = await supabase
    .from("plan_features")
    .select("feature_key, is_enabled")
    .eq("plan_id", plan);

  const features: Record<string, boolean> = {};

  (featureRows || []).forEach((feature) => {
    features[feature.feature_key] = feature.is_enabled === true;
  });

  return (
    <AnalyticsClient
      businessId={selectedBusiness.id}
      canDownloadReports={features.download_reports === true}
      canViewAdvancedAnalytics={features.advanced_analytics === true}
      canViewPredictiveAnalytics={
        features.predictive_analytics === true
      }
    />
  );
}
