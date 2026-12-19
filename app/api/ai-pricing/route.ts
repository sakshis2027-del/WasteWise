
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server";

type PricingRequest = {
  polymerType: string;
  quality: string;
  quantity: number;
  city: string;
  state: string;
};

type Comparable = {
  indicative_price_per_kg: number | string | null;
  city: string | null;
  state: string | null;
  quantity_kg: number | string;
};

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please log in to use AI pricing." },
        { status: 401 }
      );
    }

    const body = (await request.json()) as PricingRequest;

    const polymerType = String(body.polymerType || "").trim();
    const quality = String(body.quality || "").trim();
    const city = String(body.city || "").trim();
    const state = String(body.state || "").trim();
    const quantity = Number(body.quantity);

    if (
      !polymerType ||
      !quality ||
      !city ||
      !state ||
      !Number.isFinite(quantity) ||
      quantity <= 0
    ) {
      return NextResponse.json(
        { error: "Enter polymer, quality, quantity, city and state before requesting a recommendation." },
        { status: 400 }
      );
    }

    const { data: business, error: businessError } = await supabase
      .from("businesses")
      .select("id")
      .eq("owner_user_id", user.id)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (businessError || !business) {
      return NextResponse.json(
        { error: "Your business profile could not be found." },
        { status: 404 }
      );
    }

    const { data: subscription, error: subscriptionError } = await supabase
      .from("business_subscriptions")
      .select("plan_id, status, starts_at, ends_at")
      .eq("business_id", business.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (subscriptionError) {
      return NextResponse.json(
        { error: "Unable to verify your subscription." },
        { status: 500 }
      );
    }

    const now = new Date();

    const validSubscription =
      subscription &&
      ["active", "trialing"].includes(subscription.status) &&
      (!subscription.starts_at ||
        new Date(subscription.starts_at) <= now) &&
      (!subscription.ends_at ||
        new Date(subscription.ends_at) > now);

    const plan = validSubscription ? subscription.plan_id : "free";

    const { data: entitlement, error: entitlementError } = await supabase
      .from("plan_features")
      .select("is_enabled")
      .eq("plan_id", plan)
      .eq("feature_key", "ai_pricing")
      .maybeSingle();

    if (entitlementError) {
      return NextResponse.json(
        { error: "Unable to verify AI pricing access." },
        { status: 500 }
      );
    }

    if (!entitlement?.is_enabled) {
      return NextResponse.json(
        {
          error:
            "AI-Based Pricing is available on eligible Professional and Enterprise plans. Please upgrade your subscription.",
          upgradeRequired: true,
        },
        { status: 403 }
      );
    }

    // Search comparable active listings, starting with the same city.
    const findComparables = async (scope: "city" | "state" | "all") => {
      let query = supabase
        .from("materials")
        .select(
          "indicative_price_per_kg, city, state, quantity_kg"
        )
        .eq("polymer_type", polymerType)
        .eq("quality", quality)
        .eq("status", "active")
        .neq("business_id", business.id)
        .not("indicative_price_per_kg", "is", null)
        .order("created_at", { ascending: false })
        .limit(100);

      if (scope === "city") {
        query = query.ilike("city", city).ilike("state", state);
      } else if (scope === "state") {
        query = query.ilike("state", state);
      }

      return query;
    };

    let scope: "city" | "state" | "all" = "city";
    let { data: comparableRows, error: comparableError } =
      await findComparables("city");

    if (comparableError) {
      console.error("AI pricing comparable lookup error:", comparableError);
      return NextResponse.json(
        { error: "Unable to retrieve comparable listings." },
        { status: 500 }
      );
    }

    if (!comparableRows || comparableRows.length < 3) {
      scope = "state";
      const result = await findComparables("state");
      comparableRows = result.data;
      comparableError = result.error;
    }

    if (comparableError) {
      console.error("AI pricing state lookup error:", comparableError);
      return NextResponse.json(
        { error: "Unable to retrieve comparable listings." },
        { status: 500 }
      );
    }

    if (!comparableRows || comparableRows.length < 3) {
      scope = "all";
      const result = await findComparables("all");
      comparableRows = result.data;
      comparableError = result.error;
    }

    if (comparableError) {
      console.error("AI pricing market lookup error:", comparableError);
      return NextResponse.json(
        { error: "Unable to retrieve comparable listings." },
        { status: 500 }
      );
    }

    const comparables = (comparableRows || [])
      .map((row) => ({
        ...row,
        indicative_price_per_kg: Number(row.indicative_price_per_kg),
      }))
      .filter(
        (row) =>
          Number.isFinite(row.indicative_price_per_kg) &&
          row.indicative_price_per_kg > 0
      );

    if (comparables.length < 3) {
      return NextResponse.json(
        {
          error:
            "There are not enough comparable WasteWise listings to make a reliable recommendation yet. Try again when more priced listings are available.",
          insufficientData: true,
          comparableCount: comparables.length,
        },
        { status: 422 }
      );
    }

    const prices = comparables.map(
      (row) => row.indicative_price_per_kg
    );

    const sortedPrices = [...prices].sort((a, b) => a - b);
    const recommendedPrice = Number(median(prices).toFixed(2));
    const minimumPrice = Number(sortedPrices[0].toFixed(2));
    const maximumPrice = Number(
      sortedPrices[sortedPrices.length - 1].toFixed(2)
    );

    const averagePrice = Number(
      (prices.reduce((sum, value) => sum + value, 0) / prices.length).toFixed(2)
    );

    const scopeDescription =
      scope === "city"
        ? `same city (${city})`
        : scope === "state"
          ? `same state (${state})`
          : "other locations across WasteWise";

    let explanation =
      `The suggested price is based on the median of ${comparables.length} comparable active WasteWise listings for ${polymerType} material with ${quality.toLowerCase()} quality. Comparable listings were found across ${scopeDescription}. This is a platform-based indicative benchmark, not a verified market quotation.`;

    let aiExplanationGenerated = false;

    const apiKey = process.env.GEMINI_API_KEY;

    if (apiKey) {
      try {
        const geminiResponse = await fetch(
          "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": apiKey,
            },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    {
                      text: `
You are a pricing analyst for a waste-material marketplace.

Explain the following platform-derived pricing recommendation in 2 or 3 concise sentences.

Use only the supplied facts. Do not invent market rates, demand, trends, transport costs, or external market research. Do not change the recommended price.

Material polymer: ${polymerType}
Quality: ${quality}
Quantity: ${quantity} kg
Location: ${city}, ${state}
Comparable listing count: ${comparables.length}
Comparison scope: ${scopeDescription}
Observed lowest price: ₹${minimumPrice}/kg
Observed highest price: ₹${maximumPrice}/kg
Observed average price: ₹${averagePrice}/kg
Median recommendation: ₹${recommendedPrice}/kg

Explain why the median is a reasonable starting point and remind the user that the final price should account for material condition, logistics and negotiation.
                      `.trim(),
                    },
                  ],
                },
              ],
              generationConfig: {
                temperature: 0.2,
                maxOutputTokens: 180,
              },
            }),
            cache: "no-store",
          }
        );

        if (geminiResponse.ok) {
          const geminiData = await geminiResponse.json();
          const generatedText =
            geminiData?.candidates?.[0]?.content?.parts
              ?.map((part: { text?: string }) => part.text || "")
              .join(" ")
              .trim();

          if (generatedText) {
            explanation = generatedText;
            aiExplanationGenerated = true;
          }
        } else {
          console.error(
            "Gemini pricing explanation error:",
            geminiResponse.status,
            await geminiResponse.text()
          );
        }
      } catch (error) {
        console.error("Gemini pricing explanation failed:", error);
      }
    }

    return NextResponse.json({
      recommendedPrice,
      minimumPrice,
      maximumPrice,
      averagePrice,
      comparableCount: comparables.length,
      comparisonScope: scope,
      explanation,
      aiExplanationGenerated,
      currency: "INR",
      unit: "kg",
      disclaimer:
        "This recommendation is based on comparable active WasteWise listings, not independently verified market prices. Confirm material condition, logistics and buyer demand before agreeing on a price.",
    });
  } catch (error) {
    console.error("AI pricing API error:", error);

    return NextResponse.json(
      { error: "Unable to generate a pricing recommendation. Please try again." },
      { status: 500 }
    );
  }
}
