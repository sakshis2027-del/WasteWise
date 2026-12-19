
"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase-browser";

type Business = {
  id: string;
  business_name: string;
  business_type: string;
};

type Plan = {
  id: string;
  name: string;
  description: string;
};

type Subscription = {
  business_id: string;
  plan_id: string;
  status: string;
};

type Feature = {
  key: string;
  label: string;
  description: string;
};

const FEATURES: Feature[] = [
  {
    key: "marketplace",
    label: "Marketplace access",
    description: "Browse and list recyclable materials.",
  },
  {
    key: "basic_transactions",
    label: "Transactions",
    description: "Create offers and manage transactions.",
  },
  {
    key: "basic_maps",
    label: "Basic maps and pickup locations",
    description: "View pickup locations and routes.",
  },
  {
    key: "in_app_notifications",
    label: "In-app notifications",
    description: "Receive platform notifications.",
  },
  {
    key: "basic_analytics",
    label: "Basic analytics",
    description: "View essential business statistics.",
  },
  {
    key: "advanced_analytics",
    label: "Advanced analytics",
    description: "Explore detailed business performance.",
  },
  {
    key: "download_reports",
    label: "Downloadable reports",
    description: "Export business performance reports.",
  },
  {
    key: "ai_insights",
    label: "AI-powered insights",
    description: "Get waste and demand trend insights.",
  },
  {
    key: "ai_pricing",
    label: "AI pricing recommendations",
    description: "Get suggested material pricing.",
  },
  {
    key: "weather_alerts",
    label: "Weather-based collection insights",
    description: "Use weather conditions for collection planning.",
  },
  {
    key: "advanced_logistics",
    label: "Advanced logistics insights",
    description: "Access enhanced logistics analysis.",
  },
  {
    key: "multi_location",
    label: "Multi-location management",
    description: "Manage multiple operating locations.",
  },
  {
    key: "predictive_analytics",
    label: "Predictive analytics",
    description: "Explore predicted waste and demand trends.",
  },
  {
    key: "workflow_automation",
    label: "Workflow automation",
    description: "Automate selected business processes.",
  },
];

const PLAN_ORDER = ["free", "professional", "enterprise"];

export default function PlansPage() {
  const supabase = createClient();

  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [selectedBusiness, setSelectedBusiness] = useState("");
  const [plans, setPlans] = useState<Plan[]>([]);
  const [featureAccess, setFeatureAccess] = useState<
    Record<string, Record<string, boolean>>
  >({});
  const [subscription, setSubscription] =
    useState<Subscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingPlan, setSavingPlan] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      setError("");

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        setError("Please log in to manage subscriptions.");
        setLoading(false);
        return;
      }

      const [businessResult, planResult, featureResult] =
        await Promise.all([
          supabase
            .from("businesses")
            .select("id, business_name, business_type")
            .eq("owner_user_id", user.id)
            .order("business_name"),

          supabase
            .from("subscription_plans")
            .select("id, name, description")
            .eq("is_active", true),

          supabase
            .from("plan_features")
            .select("plan_id, feature_key, is_enabled"),
        ]);

      if (businessResult.error) {
        setError(businessResult.error.message);
        setLoading(false);
        return;
      }

      if (planResult.error || featureResult.error) {
        setError(
          planResult.error?.message ||
            featureResult.error?.message ||
            "Could not load subscription plans."
        );
        setLoading(false);
        return;
      }

      const businessList = businessResult.data || [];
      setBusinesses(businessList);

      const orderedPlans = [...(planResult.data || [])].sort(
        (a, b) =>
          PLAN_ORDER.indexOf(a.id) - PLAN_ORDER.indexOf(b.id)
      );

      setPlans(orderedPlans);

      const access: Record<string, Record<string, boolean>> = {};

      for (const item of featureResult.data || []) {
        if (!access[item.plan_id]) {
          access[item.plan_id] = {};
        }

        access[item.plan_id][item.feature_key] =
          item.is_enabled === true;
      }

      setFeatureAccess(access);

      if (businessList.length > 0) {
        setSelectedBusiness(businessList[0].id);
      }

      setLoading(false);
    }

    loadData();
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadSubscription() {
      if (!selectedBusiness) {
        setSubscription(null);
        return;
      }

      const { data, error: subscriptionError } = await supabase
        .from("business_subscriptions")
        .select("business_id, plan_id, status")
        .eq("business_id", selectedBusiness)
        .maybeSingle();

      if (cancelled) return;

      if (subscriptionError) {
        setError(subscriptionError.message);
        return;
      }

      setSubscription(data);
    }

    loadSubscription();

    return () => {
      cancelled = true;
    };
  }, [selectedBusiness]);

  const selectedBusinessName = useMemo(
    () =>
      businesses.find((b) => b.id === selectedBusiness)
        ?.business_name,
    [businesses, selectedBusiness]
  );

  async function activatePlan(planId: string) {
    if (!selectedBusiness) {
      setError("Please select a business first.");
      return;
    }

    if (
      subscription?.plan_id === planId &&
      subscription.status === "active"
    ) {
      setMessage("This plan is already active.");
      return;
    }

    const confirmed = window.confirm(
      `Activate the ${planId} plan for ${selectedBusinessName}? This is demo activation; no payment will be collected.`
    );

    if (!confirmed) return;

    setSavingPlan(planId);
    setMessage("");
    setError("");

    const now = new Date().toISOString();

    let result;

    if (subscription) {
      result = await supabase
        .from("business_subscriptions")
        .update({
          plan_id: planId,
          status: "active",
          starts_at: now,
          ends_at: null,
          updated_at: now,
        })
        .eq("business_id", selectedBusiness);
    } else {
      result = await supabase
        .from("business_subscriptions")
        .insert({
          business_id: selectedBusiness,
          plan_id: planId,
          status: "active",
          starts_at: now,
        });
    }

    if (result.error) {
      setError(result.error.message);
      setSavingPlan("");
      return;
    }

    setSubscription({
      business_id: selectedBusiness,
      plan_id: planId,
      status: "active",
    });

    setMessage(
      `${planId.charAt(0).toUpperCase() + planId.slice(1)} plan activated successfully in demo mode.`
    );

    setSavingPlan("");
  }

  if (loading) {
    return (
      <main className="p-8">
        <p className="text-gray-500">
          Loading subscription plans...
        </p>
      </main>
    );
  }

  if (error && businesses.length === 0) {
    return (
      <main className="p-8">
        <h1 className="text-2xl font-bold">
          Subscription Plans
        </h1>
        <p className="mt-4 text-red-600">{error}</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl space-y-8 p-6 md:p-8">
      <div>
        <p className="text-sm font-semibold uppercase tracking-wider text-green-700">
          WasteWise Membership
        </p>

        <h1 className="mt-2 text-3xl font-bold text-gray-900">
          Subscription Plans
        </h1>

        <p className="mt-2 max-w-2xl text-gray-600">
          Choose the plan that supports your waste-management
          operations and business growth.
        </p>
      </div>

      <section className="rounded-xl border border-gray-200 bg-white p-5">
        <label className="mb-2 block text-sm font-semibold text-gray-700">
          Select business
        </label>

        {businesses.length === 0 ? (
          <p className="text-sm text-amber-700">
            No business is linked to your account yet. Register a
            business before selecting a subscription.
          </p>
        ) : (
          <select
            value={selectedBusiness}
            onChange={(e) => {
              setSelectedBusiness(e.target.value);
              setMessage("");
              setError("");
            }}
            className="w-full max-w-md rounded-lg border border-gray-300 px-4 py-3 text-gray-800 outline-none focus:border-green-600"
          >
            {businesses.map((business) => (
              <option key={business.id} value={business.id}>
                {business.business_name} ({business.business_type})
              </option>
            ))}
          </select>
        )}

        {subscription && (
          <p className="mt-3 text-sm text-gray-600">
            Current plan:{" "}
            <strong className="capitalize text-green-700">
              {subscription.plan_id}
            </strong>{" "}
            · Status: {subscription.status}
          </p>
        )}
      </section>

      {message && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">
          {message}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {plans.map((plan) => {
          const isCurrent =
            subscription?.plan_id === plan.id &&
            subscription?.status === "active";

          const enabledCount = FEATURES.filter(
            (feature) =>
              featureAccess[plan.id]?.[feature.key] === true
          ).length;

          return (
            <section
              key={plan.id}
              className={`flex flex-col rounded-2xl border bg-white p-6 shadow-sm ${
                plan.id === "professional"
                  ? "border-green-600 ring-1 ring-green-600"
                  : "border-gray-200"
              }`}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold capitalize text-gray-900">
                  {plan.name}
                </h2>

                {plan.id === "professional" && (
                  <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-800">
                    Popular
                  </span>
                )}

                {isCurrent && (
                  <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-800">
                    Current plan
                  </span>
                )}
              </div>

              <p className="mt-3 min-h-12 text-sm text-gray-600">
                {plan.description}
              </p>

              <div className="mt-5">
                <p className="text-2xl font-bold text-gray-900">
                  Pricing to be announced
                </p>

                <p className="mt-1 text-xs text-gray-500">
                  Monthly subscription pricing will be finalised
                  later.
                </p>
              </div>

              <p className="mt-5 text-sm font-semibold text-gray-800">
                {enabledCount} of {FEATURES.length} features included
              </p>

              <div className="mt-4 flex-1 space-y-4">
                {FEATURES.map((feature) => {
                  const enabled =
                    featureAccess[plan.id]?.[feature.key] === true;

                  return (
                    <div
                      key={feature.key}
                      className="flex gap-3"
                    >
                      <span
                        className={`mt-0.5 text-sm font-bold ${
                          enabled
                            ? "text-green-600"
                            : "text-gray-300"
                        }`}
                      >
                        {enabled ? "✓" : "—"}
                      </span>

                      <div>
                        <p
                          className={`text-sm font-medium ${
                            enabled
                              ? "text-gray-900"
                              : "text-gray-400"
                          }`}
                        >
                          {feature.label}
                        </p>

                        <p className="text-xs text-gray-500">
                          {feature.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={
                  !selectedBusiness ||
                  isCurrent ||
                  savingPlan !== ""
                }
                onClick={() => activatePlan(plan.id)}
                className={`mt-8 w-full rounded-lg px-4 py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                  plan.id === "professional"
                    ? "bg-green-700 text-white hover:bg-green-800"
                    : "border border-gray-300 bg-white text-gray-800 hover:bg-gray-50"
                }`}
              >
                {savingPlan === plan.id
                  ? "Activating..."
                  : isCurrent
                    ? "Currently Active"
                    : `Select ${plan.name}`}
              </button>
            </section>
          );
        })}
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
        <p className="text-sm font-semibold text-amber-900">
          Demo subscription mode
        </p>

        <p className="mt-1 text-sm text-amber-800">
          Plan selection currently updates the subscription record
          without collecting payment. Paid activation will be
          connected to verified Cashfree payments after payment
          integration is completed.
        </p>
      </div>
    </main>
  );
}
