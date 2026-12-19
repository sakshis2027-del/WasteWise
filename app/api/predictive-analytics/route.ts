
import { connection, NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { createClient } from "@/lib/supabase-server";

type MonthlyData = {
  month: string;
  wasteSupply: number;
  recoveredSupply: number;
  demand: number;
  transactionValue: number;
};

function forecast(values: number[], monthsAhead: number) {
  const n = values.length;

  if (n === 0) return 0;

  const mean = values.reduce((sum, value) => sum + value, 0) / n;

  if (n < 3) return mean * monthsAhead;

  const xMean = (n - 1) / 2;
  const yMean = mean;

  let numerator = 0;
  let denominator = 0;

  values.forEach((value, index) => {
    numerator += (index - xMean) * (value - yMean);
    denominator += (index - xMean) ** 2;
  });

  const slope = denominator ? numerator / denominator : 0;
  const nextValue = mean + slope * ((n - 1) + monthsAhead / 2);

  return Math.max(0, nextValue);
}

export async function GET(request: NextRequest) {
  try {
    // Make this GET handler request-dependent before accessing request data.
    await connection();

    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please log in to access Predictive Analytics." },
        { status: 401 }
      );
    }

    const businessId = request.nextUrl.searchParams.get("business_id");

    if (!businessId) {
      return NextResponse.json(
        { error: "A business must be selected." },
        { status: 400 }
      );
    }

    const { data: business, error: businessError } = await supabase
      .from("businesses")
      .select("id, business_name")
      .eq("id", businessId)
      .eq("owner_user_id", user.id)
      .maybeSingle();

    if (businessError || !business) {
      return NextResponse.json(
        { error: "The selected business could not be verified." },
        { status: 403 }
      );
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
      .eq("feature_key", "predictive_analytics")
      .maybeSingle();

    if (feature?.is_enabled !== true) {
      return NextResponse.json(
        {
          error:
            "Predictive Analytics requires an eligible Enterprise subscription.",
        },
        { status: 403 }
      );
    }

    const start = new Date();
    start.setDate(1);
    start.setHours(0, 0, 0, 0);
    start.setMonth(start.getMonth() - 5);

    const startIso = start.toISOString();

    const [materialResult, transactionResult] = await Promise.all([
      supabase
        .from("materials")
        .select("id, listing_type, quantity_kg, created_at")
        .eq("business_id", businessId)
        .gte("created_at", startIso)
        .in("listing_type", ["waste", "recovered_material"])
        .order("created_at", { ascending: true }),

      supabase
        .from("transactions")
        .select(
          "id, buyer_business_id, seller_business_id, quantity_kg, total_amount, status, created_at"
        )
        .or(
          `seller_business_id.eq.${businessId},buyer_business_id.eq.${businessId}`
        )
        .eq("status", "completed")
        .gte("created_at", startIso)
        .order("created_at", { ascending: true }),
    ]);

    if (materialResult.error) {
      return NextResponse.json(
        {
          error: `Unable to load material history: ${materialResult.error.message}`,
        },
        { status: 500 }
      );
    }

    if (transactionResult.error) {
      return NextResponse.json(
        {
          error: `Unable to load transaction history: ${transactionResult.error.message}`,
        },
        { status: 500 }
      );
    }

    const monthly: MonthlyData[] = [];

    for (let index = 5; index >= 0; index--) {
      const date = new Date();
      date.setDate(1);
      date.setHours(0, 0, 0, 0);
      date.setMonth(date.getMonth() - index);

      monthly.push({
        month: date.toLocaleDateString("en-IN", {
          month: "short",
          year: "numeric",
        }),
        wasteSupply: 0,
        recoveredSupply: 0,
        demand: 0,
        transactionValue: 0,
      });
    }

    const getMonthIndex = (value: string) => {
      const date = new Date(value);

      return monthly.findIndex(
        (item) =>
          date.toLocaleDateString("en-IN", {
            month: "short",
            year: "numeric",
          }) === item.month
      );
    };

    for (const material of materialResult.data || []) {
      const index = getMonthIndex(material.created_at);
      if (index < 0) continue;

      const quantity = Number(material.quantity_kg || 0);

      if (material.listing_type === "waste") {
        monthly[index].wasteSupply += quantity;
      } else if (material.listing_type === "recovered_material") {
        monthly[index].recoveredSupply += quantity;
      }
    }

    for (const transaction of transactionResult.data || []) {
      const index = getMonthIndex(transaction.created_at);
      if (index < 0) continue;

      const quantity = Number(transaction.quantity_kg || 0);
      const value = Number(transaction.total_amount || 0);

      if (transaction.buyer_business_id === businessId) {
        monthly[index].demand += quantity;
      }

      monthly[index].transactionValue += value;
    }

    const series = {
      wasteSupply: monthly.map((item) => item.wasteSupply),
      recoveredSupply: monthly.map((item) => item.recoveredSupply),
      demand: monthly.map((item) => item.demand),
      transactionValue: monthly.map((item) => item.transactionValue),
    };

    const activityMonths = monthly.filter(
      (item) =>
        item.wasteSupply > 0 ||
        item.recoveredSupply > 0 ||
        item.demand > 0 ||
        item.transactionValue > 0
    ).length;

    const totalTransactions = (transactionResult.data || []).length;

    const reliability =
      activityMonths >= 5 && totalTransactions >= 12
        ? "Good"
        : activityMonths >= 3 && totalTransactions >= 5
          ? "Moderate"
          : "Limited";

    const projections = [1, 2, 3].map((monthsAhead) => ({
      monthsAhead,
      wasteSupply: forecast(series.wasteSupply, monthsAhead),
      recoveredSupply: forecast(series.recoveredSupply, monthsAhead),
      demand: forecast(series.demand, monthsAhead),
      transactionValue: forecast(series.transactionValue, monthsAhead),
    }));

    return NextResponse.json({
      business,
      monthly,
      projections,
      reliability,
      activityMonths,
      totalTransactions,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    // Preserve Next.js internal errors used for dynamic rendering.
    unstable_rethrow(error);

    console.error("Predictive analytics error:", error);

    return NextResponse.json(
      {
        error:
          "An unexpected error occurred while generating forecasts.",
      },
      { status: 500 }
    );
  }
}
