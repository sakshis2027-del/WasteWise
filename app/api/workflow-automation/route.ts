import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server";

const EVENT_KEYS = [
  "offer_received",
  "offer_accepted",
  "offer_rejected",
  "payment_success",
] as const;

type EventKey = (typeof EVENT_KEYS)[number];

async function getBusinessAccess(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  businessId: string
) {
  const { data: business, error: businessError } = await supabase
    .from("businesses")
    .select("id, business_name")
    .eq("id", businessId)
    .eq("owner_user_id", userId)
    .maybeSingle();

  if (businessError || !business) {
    return { allowed: false, business: null, plan: "free" };
  }

  const { data: subscription } = await supabase
    .from("business_subscriptions")
    .select("plan_id, status, starts_at, ends_at")
    .eq("business_id", businessId)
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
    .eq("feature_key", "workflow_automation")
    .maybeSingle();

  return {
    allowed: feature?.is_enabled === true,
    business,
    plan,
  };
}

export async function GET() {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please log in." },
        { status: 401 }
      );
    }

    const { data: businesses, error: businessError } = await supabase
      .from("businesses")
      .select("id, business_name")
      .eq("owner_user_id", user.id)
      .order("created_at", { ascending: true });

    if (businessError) {
      throw new Error(businessError.message);
    }

    const businessResults = await Promise.all(
      (businesses || []).map(async (business) => {
        const access = await getBusinessAccess(
          supabase,
          user.id,
          business.id
        );

        return {
          id: business.id,
          business_name: business.business_name,
          plan: access.plan,
          hasAccess: access.allowed,
        };
      })
    );

    const accessibleIds = businessResults
      .filter((business) => business.hasAccess)
      .map((business) => business.id);

    let rules: {
      business_id: string;
      event_key: EventKey;
      enabled: boolean;
    }[] = [];

    if (accessibleIds.length > 0) {
      const { data, error } = await supabase
        .from("workflow_rules")
        .select("business_id, event_key, enabled")
        .eq("user_id", user.id)
        .in("business_id", accessibleIds);

      if (error) {
        throw new Error(error.message);
      }

      rules = (data || []) as typeof rules;
    }

    return NextResponse.json({
      businesses: businessResults,
      rules,
      events: EVENT_KEYS,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not load workflow settings.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please log in." },
        { status: 401 }
      );
    }

    const body = await request.json();

    const businessId =
      typeof body.businessId === "string" ? body.businessId : "";

    const eventKey = body.eventKey as EventKey;
    const enabled = body.enabled;

    if (
      !businessId ||
      !EVENT_KEYS.includes(eventKey) ||
      typeof enabled !== "boolean"
    ) {
      return NextResponse.json(
        { error: "Invalid automation settings." },
        { status: 400 }
      );
    }

    const access = await getBusinessAccess(
      supabase,
      user.id,
      businessId
    );

    if (!access.business) {
      return NextResponse.json(
        { error: "Business ownership could not be verified." },
        { status: 403 }
      );
    }

    if (!access.allowed) {
      return NextResponse.json(
        {
          error:
            "Workflow Automation requires an active Enterprise subscription.",
        },
        { status: 403 }
      );
    }

    const { error } = await supabase
      .from("workflow_rules")
      .upsert(
        {
          user_id: user.id,
          business_id: businessId,
          event_key: eventKey,
          enabled,
          updated_at: new Date().toISOString(),
        },
        {
          onConflict: "user_id,business_id,event_key",
        }
      );

    if (error) {
      throw new Error(error.message);
    }

    return NextResponse.json({
      success: true,
      message: enabled
        ? "Automation enabled."
        : "Automation disabled.",
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not update automation.",
      },
      { status: 500 }
    );
  }
}