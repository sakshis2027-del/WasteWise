
"use client";

import { useState } from "react";

type Business = {
  id: string;
  business_name: string;
  business_type: string;
};

type InsightsResult = {
  success: boolean;
  businessName: string;
  period: number;
  generatedAt: string;
  metrics: {
    materials: {
      totalListings: number;
      totalQuantityKg: number;
      averageIndicativePricePerKg: number;
    };
    offers: {
      total: number;
      accepted: number;
      pending: number;
      rejected: number;
    };
    transactions: {
      total: number;
      completed: number;
      completedQuantityKg: number;
      completedTransactionValue: number;
    };
  };
  insights: {
    overview: string;
    observations: string[];
    actions: {
      title: string;
      detail: string;
      priority: string;
    }[];
  };
};

export default function AIInsightsClient({
  businesses,
}: {
  businesses: Business[];
}) {
  const [businessId, setBusinessId] = useState(
    businesses[0]?.id || ""
  );
  const [period, setPeriod] = useState("90");
  const [result, setResult] = useState<InsightsResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function generateInsights() {
    if (!businessId) {
      setError("Please create or select a business first.");
      return;
    }

    setLoading(true);
    setError("");
    setResult(null);

    try {
      const response = await fetch("/api/ai-insights", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          businessId,
          period,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Unable to generate insights."
        );
      }

      setResult(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }

  const formatNumber = (value: number) =>
    new Intl.NumberFormat("en-IN", {
      maximumFractionDigits: 2,
    }).format(value);

  const formatCurrency = (value: number) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(value);

  if (businesses.length === 0) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-8">
        <h1 className="text-2xl font-bold text-gray-900">
          AI Insights
        </h1>
        <p className="mt-3 text-gray-600">
          You need to create a business profile before generating
          business insights.
        </p>
        <a
          href="/onboarding/business"
          className="mt-5 inline-block rounded-lg bg-emerald-700 px-5 py-3 font-semibold text-white"
        >
          Create Business Profile
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <div>
        <p className="text-sm font-semibold uppercase tracking-wider text-emerald-700">
          Business Intelligence
        </p>
        <h1 className="mt-2 text-3xl font-bold text-gray-900">
          AI Insights
        </h1>
        <p className="mt-2 text-gray-600">
          Understand your business activity and discover
          practical opportunities using AI-powered analysis.
        </p>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-6">
        <h2 className="text-lg font-bold text-gray-900">
          Generate Business Insights
        </h2>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Select Business
            </label>
            <select
              value={businessId}
              onChange={(e) => {
                setBusinessId(e.target.value);
                setResult(null);
                setError("");
              }}
              className="w-full rounded-lg border border-gray-300 px-4 py-3"
            >
              {businesses.map((business) => (
                <option key={business.id} value={business.id}>
                  {business.business_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Analysis Period
            </label>
            <select
              value={period}
              onChange={(e) => {
                setPeriod(e.target.value);
                setResult(null);
              }}
              className="w-full rounded-lg border border-gray-300 px-4 py-3"
            >
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
              <option value="180">Last 6 months</option>
              <option value="365">Last 12 months</option>
            </select>
          </div>
        </div>

        <button
          onClick={generateInsights}
          disabled={loading}
          className="mt-5 rounded-lg bg-emerald-700 px-6 py-3 font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Analyzing Business Data..." : "Generate AI Insights"}
        </button>

        <p className="mt-3 text-xs text-gray-500">
          Analysis is generated from the selected business's
          available materials, offers and transactions.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading && (
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-emerald-100 border-t-emerald-700" />
          <p className="mt-4 font-semibold text-gray-800">
            Analyzing your business...
          </p>
          <p className="mt-1 text-sm text-gray-500">
            This may take a few seconds.
          </p>
        </div>
      )}

      {result && (
        <>
          <div>
            <h2 className="text-xl font-bold text-gray-900">
              Business Performance
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              {result.businessName} · Last {result.period} days
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label="Material Listings"
              value={formatNumber(
                result.metrics.materials.totalListings
              )}
            />
            <MetricCard
              label="Material Quantity"
              value={`${formatNumber(
                result.metrics.materials.totalQuantityKg
              )} kg`}
            />
            <MetricCard
              label="Completed Transactions"
              value={formatNumber(
                result.metrics.transactions.completed
              )}
            />
            <MetricCard
              label="Transaction Value"
              value={formatCurrency(
                result.metrics.transactions.completedTransactionValue
              )}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-gray-200 bg-white p-6">
              <h3 className="font-bold text-gray-900">
                Offer Activity
              </h3>
              <div className="mt-4 space-y-3 text-sm">
                <MetricLine
                  label="Total Offers"
                  value={result.metrics.offers.total}
                />
                <MetricLine
                  label="Accepted"
                  value={result.metrics.offers.accepted}
                />
                <MetricLine
                  label="Pending"
                  value={result.metrics.offers.pending}
                />
                <MetricLine
                  label="Rejected"
                  value={result.metrics.offers.rejected}
                />
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-6">
              <h3 className="font-bold text-gray-900">
                Transaction Activity
              </h3>
              <div className="mt-4 space-y-3 text-sm">
                <MetricLine
                  label="All Transactions"
                  value={result.metrics.transactions.total}
                />
                <MetricLine
                  label="Completed"
                  value={result.metrics.transactions.completed}
                />
                <MetricLine
                  label="Traded Quantity"
                  value={`${formatNumber(
                    result.metrics.transactions.completedQuantityKg
                  )} kg`}
                />
                <MetricLine
                  label="Average Indicative Material Price"
                  value={formatCurrency(
                    result.metrics.materials.averageIndicativePricePerKg
                  ) + " / kg"}
                />
              </div>
            </div>
          </div>

          <section className="rounded-xl border border-emerald-200 bg-emerald-50 p-6">
            <h2 className="text-lg font-bold text-emerald-900">
              AI Business Assessment
            </h2>
            <p className="mt-3 leading-7 text-gray-800">
              {result.insights.overview}
            </p>
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-6">
            <h2 className="text-xl font-bold text-gray-900">
              Key Observations
            </h2>

            <div className="mt-5 space-y-4">
              {result.insights.observations.map((item, index) => (
                <div key={index} className="flex gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-800">
                    {index + 1}
                  </span>
                  <p className="leading-6 text-gray-700">{item}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-6">
            <h2 className="text-xl font-bold text-gray-900">
              Recommended Business Actions
            </h2>

            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {result.insights.actions.map((action, index) => (
                <div
                  key={index}
                  className="rounded-lg border border-gray-200 p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-bold text-gray-900">
                      {action.title}
                    </h3>
                    <span
                      className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                        action.priority === "High"
                          ? "bg-red-100 text-red-700"
                          : action.priority === "Medium"
                            ? "bg-amber-100 text-amber-700"
                            : "bg-gray-100 text-gray-700"
                      }`}
                    >
                      {action.priority}
                    </span>
                  </div>
                  <p className="mt-3 text-sm leading-6 text-gray-600">
                    {action.detail}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <p className="text-xs text-gray-500">
            Generated on{" "}
            {new Date(result.generatedAt).toLocaleString("en-IN")}.
            AI recommendations are advisory and should be reviewed
            before business decisions are made.
          </p>
        </>
      )}
    </div>
  );
}

function MetricCard({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5">
      <p className="text-sm text-gray-500">{label}</p>
      <p className="mt-2 break-words text-2xl font-bold text-gray-900">
        {value}
      </p>
    </div>
  );
}

function MetricLine({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-gray-100 pb-3">
      <span className="text-gray-600">{label}</span>
      <span className="font-semibold text-gray-900">{value}</span>
    </div>
  );
}
