
"use client";

import { useEffect, useState } from "react";

type Business = {
  id: string;
  business_name: string;
};

type MonthlyData = {
  month: string;
  wasteSupply: number;
  recoveredSupply: number;
  demand: number;
  transactionValue: number;
};

type Projection = {
  monthsAhead: number;
  wasteSupply: number;
  recoveredSupply: number;
  demand: number;
  transactionValue: number;
};

type ForecastData = {
  business: Business;
  monthly: MonthlyData[];
  projections: Projection[];
  reliability: "Good" | "Moderate" | "Limited";
  activityMonths: number;
  totalTransactions: number;
  generatedAt: string;
};

type Props = {
  businessId: string;
  hasAccess: boolean;
};

function number(value: number) {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 0,
  }).format(value);
}

function money(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

export default function PredictiveAnalyticsClient({
  businessId,
  hasAccess,
}: Props) {
  const [data, setData] = useState<ForecastData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    if (!hasAccess || !businessId) {
      setData(null);
      setError("");
      setLoading(false);
      return;
    }

    async function loadForecast() {
      setLoading(true);
      setError("");
      setData(null);

      try {
        const response = await fetch(
          `/api/predictive-analytics?business_id=${encodeURIComponent(businessId)}`,
          { cache: "no-store" }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.error || "Unable to generate forecasts."
          );
        }

        if (!cancelled) {
          setData(result as ForecastData);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load forecasts."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadForecast();

    return () => {
      cancelled = true;
    };
  }, [businessId, hasAccess]);

  if (!businessId) return null;

  if (!hasAccess) {
    return (
      <section className="space-y-5 border-t pt-8">
        <div>
          <h2 className="text-2xl font-bold text-black">
            Predictive Analytics
          </h2>
          <p className="mt-2 text-sm text-gray-600">
            Forecast material supply, buyer demand and transaction value
            using historical WasteWise activity.
          </p>
        </div>

        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-7">
          <h3 className="text-xl font-bold text-emerald-900">
            Enterprise Feature
          </h3>
          <p className="mt-2 text-sm text-emerald-800">
            Upgrade to an eligible Enterprise subscription to access
            supply forecasts, demand projections and transaction predictions.
          </p>
          <a
            href="/dashboard/plans"
            className="mt-5 inline-block rounded-lg bg-emerald-700 px-5 py-3 font-semibold text-white"
          >
            View Plans
          </a>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-7 border-t pt-8 !text-black">
      <div>
        <h2 className="text-2xl font-bold text-black">
          Predictive Analytics
        </h2>
        <p className="mt-2 text-sm text-gray-600">
          Forecast material supply, buyer demand and transaction value
          using your historical WasteWise activity.
        </p>
      </div>

      {loading && (
        <p className="py-10 text-center text-gray-600">
          Analysing historical data and generating forecasts...
        </p>
      )}

      {error && (
        <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-red-700">
          {error}
        </div>
      )}

      {!loading && !error && data && (
        <>
          <section className="rounded-xl border bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-black">
                  Forecast reliability
                </h3>
                <p className="mt-1 text-sm text-gray-600">
                  Based on historical activity, not a guarantee of future results.
                </p>
              </div>

              <span
                className={`rounded-full px-4 py-2 text-sm font-semibold ${
                  data.reliability === "Good"
                    ? "bg-green-100 text-green-800"
                    : data.reliability === "Moderate"
                      ? "bg-yellow-100 text-yellow-800"
                      : "bg-red-100 text-red-800"
                }`}
              >
                {data.reliability} data confidence
              </span>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg bg-gray-50 p-4">
                <p className="text-sm text-gray-600">
                  Active historical months
                </p>
                <p className="mt-1 text-2xl font-bold">
                  {data.activityMonths} / 6
                </p>
              </div>

              <div className="rounded-lg bg-gray-50 p-4">
                <p className="text-sm text-gray-600">
                  Completed transactions
                </p>
                <p className="mt-1 text-2xl font-bold">
                  {number(data.totalTransactions)}
                </p>
              </div>
            </div>

            {data.reliability === "Limited" && (
              <p className="mt-4 rounded-lg bg-yellow-50 p-3 text-sm text-yellow-900">
                Historical activity is limited. Treat these projections as
                preliminary estimates. More listing and transaction history
                will improve the usefulness of future forecasts.
              </p>
            )}
          </section>

          <section className="space-y-3">
            <h3 className="text-xl font-bold">
              Historical performance
            </h3>

            <div className="overflow-x-auto rounded-xl border bg-white shadow-sm">
              <table className="w-full min-w-[750px] text-left text-sm">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="p-3">Month</th>
                    <th className="p-3">Waste supply (kg)</th>
                    <th className="p-3">Recovered supply (kg)</th>
                    <th className="p-3">Buyer demand (kg)</th>
                    <th className="p-3">Transaction value</th>
                  </tr>
                </thead>
                <tbody>
                  {data.monthly.map((item) => (
                    <tr key={item.month} className="border-t">
                      <td className="p-3 font-medium">{item.month}</td>
                      <td className="p-3">{number(item.wasteSupply)}</td>
                      <td className="p-3">{number(item.recoveredSupply)}</td>
                      <td className="p-3">{number(item.demand)}</td>
                      <td className="p-3">
                        {money(item.transactionValue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-4">
            <div>
              <h3 className="text-xl font-bold">Future projections</h3>
              <p className="mt-1 text-sm text-gray-600">
                Estimated totals for each upcoming forecast period.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              {data.projections.map((item) => (
                <article
                  key={item.monthsAhead}
                  className="rounded-xl border bg-white p-5 shadow-sm"
                >
                  <h4 className="text-lg font-bold">
                    Next {item.monthsAhead * 30} days
                  </h4>

                  <div className="mt-5 space-y-4">
                    <div>
                      <p className="text-sm text-gray-600">Waste supply</p>
                      <p className="text-2xl font-bold">
                        {number(item.wasteSupply)} kg
                      </p>
                    </div>

                    <div>
                      <p className="text-sm text-gray-600">
                        Recovered supply
                      </p>
                      <p className="text-2xl font-bold">
                        {number(item.recoveredSupply)} kg
                      </p>
                    </div>

                    <div>
                      <p className="text-sm text-gray-600">Buyer demand</p>
                      <p className="text-2xl font-bold">
                        {number(item.demand)} kg
                      </p>
                    </div>

                    <div className="border-t pt-4">
                      <p className="text-sm text-gray-600">
                        Transaction value
                      </p>
                      <p className="text-2xl font-bold text-emerald-700">
                        {money(item.transactionValue)}
                      </p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section className="rounded-xl border bg-white p-5 shadow-sm">
            <h3 className="text-lg font-bold">
              How to interpret these forecasts
            </h3>

            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-gray-700">
              <li>
                Supply is based on the quantity of material listings created
                by this business.
              </li>
              <li>
                Buyer demand is based on completed transactions where this
                business is the buyer.
              </li>
              <li>
                Transaction value includes completed transactions where this
                business is either buyer or seller.
              </li>
              <li>
                Projections use a linear trend from the six-month historical
                series.
              </li>
              <li>
                These are estimates, not guaranteed future outcomes.
              </li>
            </ul>

            <p className="mt-4 text-xs text-gray-500">
              Generated:{" "}
              {new Date(data.generatedAt).toLocaleString("en-IN")}
            </p>
          </section>
        </>
      )}
    </section>
  );
}
