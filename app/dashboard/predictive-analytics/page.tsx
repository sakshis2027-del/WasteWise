
import { connection } from "next/server";
import { createClient } from "@/lib/supabase-server";
import PredictiveAnalyticsClient from "../../api/predictive-analytics/PredictiveAnalyticsClient";

export const instant = false;

type Props = {
  searchParams: Promise<{
    business_id?: string;
  }>;
};

export default async function PredictiveAnalyticsPage({
  searchParams,
}: Props) {
  await connection();

  const params = await searchParams;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <PredictiveAnalyticsClient
        businessId=""
        hasAccess={false}
      />
    );
  }

  const { data: businesses } = await supabase
    .from("businesses")
    .select("id, business_name")
    .eq("owner_user_id", user.id)
    .order("created_at", { ascending: true });

  const businessList = businesses || [];

  const selectedBusiness =
    businessList.find((item) => item.id === params.business_id) ||
    businessList[0];

  if (!selectedBusiness) {
    return (
      <PredictiveAnalyticsClient
        businessId=""
        hasAccess={false}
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

  const { data: feature } = await supabase
    .from("plan_features")
    .select("is_enabled")
    .eq("plan_id", plan)
    .eq("feature_key", "predictive_analytics")
    .maybeSingle();

  return (
    <PredictiveAnalyticsClient
      businessId={selectedBusiness.id}
      hasAccess={feature?.is_enabled === true}
    />
  );
}
