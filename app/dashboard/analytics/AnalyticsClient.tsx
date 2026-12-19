
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";
import PredictiveAnalyticsClient from "../../api/predictive-analytics/PredictiveAnalyticsClient";

type Transaction = {
  id: string;
  material_id: string;
  seller_business_id: string;
  buyer_business_id: string;
  quantity_kg: number | string;
  agreed_price_per_kg: number | string | null;
  total_amount: number | string | null;
  payment_status: string;
  status: string;
  created_at: string;
};

type Material = {
  id: string;
  material_name: string;
};

type Business = {
  id: string;
  business_name: string;
  business_type: string;
};

type Props = {
  businessId: string;
  canDownloadReports: boolean;
  canViewAdvancedAnalytics: boolean;
  canViewPredictiveAnalytics: boolean;
};

type DateRange = "30d" | "90d" | "6m" | "12m";

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value || 0);

const number = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
  }).format(value || 0);

const percentage = (value: number) => `${value.toFixed(1)}%`;

const getRangeStart = (range: DateRange) => {
  const date = new Date();

  if (range === "30d") {
    date.setDate(date.getDate() - 29);
  } else if (range === "90d") {
    date.setDate(date.getDate() - 89);
  } else if (range === "6m") {
    date.setMonth(date.getMonth() - 6);
  } else {
    date.setFullYear(date.getFullYear() - 1);
  }

  date.setHours(0, 0, 0, 0);
  return date;
};

export default function AnalyticsClient({
  businessId,
  canDownloadReports,
  canViewAdvancedAnalytics,
  canViewPredictiveAnalytics,
}: Props) {
  const router = useRouter();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [range, setRange] = useState<DateRange>("6m");

  useEffect(() => {
    let cancelled = false;

    async function loadAnalytics() {
      setLoading(true);
      setError("");

      const supabase = createClient();

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        if (!cancelled) {
          setError("Please log in to view analytics.");
          setLoading(false);
        }
        return;
      }

      const { data: businessData, error: businessError } =
        await supabase
          .from("businesses")
          .select("id, business_name, business_type")
          .eq("owner_user_id", user.id)
          .order("created_at", { ascending: true });

      if (businessError) {
        if (!cancelled) {
          setError(businessError.message);
          setLoading(false);
        }
        return;
      }

      const businessList = (businessData || []) as Business[];

      if (!cancelled) {
        setBusinesses(businessList);
      }

      if (!businessId) {
        if (!cancelled) {
          setTransactions([]);
          setMaterials([]);
          setLoading(false);
        }
        return;
      }

      const isOwnedBusiness = businessList.some(
        (business) => business.id === businessId
      );

      if (!isOwnedBusiness) {
        if (!cancelled) {
          setError("The selected business could not be verified.");
          setTransactions([]);
          setMaterials([]);
          setLoading(false);
        }
        return;
      }

      const { data: transactionData, error: transactionError } =
        await supabase
          .from("transactions")
          .select(
            "id, material_id, seller_business_id, buyer_business_id, quantity_kg, agreed_price_per_kg, total_amount, payment_status, status, created_at"
          )
          .or(
            `seller_business_id.eq.${businessId},buyer_business_id.eq.${businessId}`
          )
          .order("created_at", { ascending: false });

      if (transactionError) {
        if (!cancelled) {
          setError(transactionError.message);
          setTransactions([]);
          setMaterials([]);
          setLoading(false);
        }
        return;
      }

      const transactionList = (transactionData || []) as Transaction[];

      if (!cancelled) {
        setTransactions(transactionList);
      }

      const materialIds = Array.from(
        new Set(
          transactionList
            .map((transaction) => transaction.material_id)
            .filter(Boolean)
        )
      );

      if (materialIds.length === 0) {
        if (!cancelled) {
          setMaterials([]);
          setLoading(false);
        }
        return;
      }

      const { data: materialData, error: materialError } =
        await supabase
          .from("materials")
          .select("id, material_name")
          .in("id", materialIds);

      if (materialError) {
        if (!cancelled) {
          setError(
            `Unable to load material names: ${materialError.message}`
          );
          setMaterials([]);
        }
      } else if (!cancelled) {
        setMaterials((materialData || []) as Material[]);
      }

      if (!cancelled) {
        setLoading(false);
      }
    }

    void loadAnalytics();

    return () => {
      cancelled = true;
    };
  }, [businessId]);

  const materialNames = useMemo(
    () =>
      new Map(
        materials.map((material) => [
          material.id,
          material.material_name,
        ])
      ),
    [materials]
  );

  const getMaterialName = (id: string) =>
    materialNames.get(id) || "Unknown Material";

  const filteredTransactions = useMemo(() => {
    const start = getRangeStart(range);

    return transactions.filter(
      (transaction) =>
        new Date(transaction.created_at) >= start
    );
  }, [transactions, range]);

  const totalTransactions = filteredTransactions.length;

  const totalQuantity = filteredTransactions.reduce(
    (sum, transaction) =>
      sum + Number(transaction.quantity_kg || 0),
    0
  );

  const totalValue = filteredTransactions.reduce(
    (sum, transaction) =>
      sum + Number(transaction.total_amount || 0),
    0
  );

  const completedTransactions = filteredTransactions.filter(
    (transaction) => transaction.status === "completed"
  ).length;

  const successfulPayments = filteredTransactions.filter(
    (transaction) => transaction.payment_status === "success"
  );

  const pendingPayments = filteredTransactions.filter(
    (transaction) => transaction.payment_status === "pending"
  );

  const failedPayments = filteredTransactions.filter(
    (transaction) => transaction.payment_status === "failed"
  );

  const notStartedPayments = filteredTransactions.filter(
    (transaction) =>
      !transaction.payment_status ||
      transaction.payment_status === "not_started"
  );

  const paidValue = successfulPayments.reduce(
    (sum, transaction) =>
      sum + Number(transaction.total_amount || 0),
    0
  );

  const averageTransactionValue =
    totalTransactions > 0
      ? totalValue / totalTransactions
      : 0;

  const averagePricePerKg =
    totalQuantity > 0 ? totalValue / totalQuantity : 0;

  const completionRate =
    totalTransactions > 0
      ? (completedTransactions / totalTransactions) * 100
      : 0;

  const paymentSuccessRate =
    totalTransactions > 0
      ? (successfulPayments.length / totalTransactions) * 100
      : 0;

  const trendData = useMemo(() => {
    const start = getRangeStart(range);
    const now = new Date();

    let buckets: {
      label: string;
      start: Date;
      count: number;
      quantity: number;
      value: number;
    }[] = [];

    if (range === "30d") {
      buckets = Array.from({ length: 30 }, (_, index) => {
        const date = new Date(start);
        date.setDate(start.getDate() + index);

        return {
          label: date.toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
          }),
          start: date,
          count: 0,
          quantity: 0,
          value: 0,
        };
      });
    } else if (range === "90d") {
      buckets = Array.from({ length: 13 }, (_, index) => {
        const date = new Date(start);
        date.setDate(start.getDate() + index * 7);

        return {
          label: `Week ${index + 1}`,
          start: date,
          count: 0,
          quantity: 0,
          value: 0,
        };
      });
    } else {
      const monthCount = range === "6m" ? 6 : 12;

      buckets = Array.from({ length: monthCount }, (_, index) => {
        const date = new Date();
        date.setDate(1);
        date.setMonth(date.getMonth() - (monthCount - 1 - index));
        date.setHours(0, 0, 0, 0);

        return {
          label: date.toLocaleDateString("en-IN", {
            month: "short",
            year: "2-digit",
          }),
          start: date,
          count: 0,
          quantity: 0,
          value: 0,
        };
      });
    }

    filteredTransactions.forEach((transaction) => {
      const transactionDate = new Date(transaction.created_at);

      let bucketIndex = -1;

      if (range === "30d") {
        const dayDifference = Math.floor(
          (new Date(
            transactionDate.getFullYear(),
            transactionDate.getMonth(),
            transactionDate.getDate()
          ).getTime() -
            new Date(
              start.getFullYear(),
              start.getMonth(),
              start.getDate()
            ).getTime()) /
            86400000
        );

        bucketIndex = dayDifference;
      } else if (range === "90d") {
        const dayDifference = Math.floor(
          (transactionDate.getTime() - start.getTime()) /
            86400000
        );

        bucketIndex = Math.floor(dayDifference / 7);
      } else {
        bucketIndex = buckets.findIndex(
          (bucket) =>
            bucket.start.getMonth() ===
              transactionDate.getMonth() &&
            bucket.start.getFullYear() ===
              transactionDate.getFullYear()
        );
      }

      if (bucketIndex >= 0 && bucketIndex < buckets.length) {
        buckets[bucketIndex].count += 1;
        buckets[bucketIndex].quantity += Number(
          transaction.quantity_kg || 0
        );
        buckets[bucketIndex].value += Number(
          transaction.total_amount || 0
        );
      }
    });

    return buckets.filter((bucket) => bucket.start <= now);
  }, [filteredTransactions, range]);

  const maxTrendValue = Math.max(
    ...trendData.map((item) => item.value),
    1
  );

  const materialPerformance = useMemo(() => {
    const map = new Map<
      string,
      { quantity: number; count: number; value: number }
    >();

    filteredTransactions.forEach((transaction) => {
      const material = getMaterialName(transaction.material_id);

      const current = map.get(material) || {
        quantity: 0,
        count: 0,
        value: 0,
      };

      current.quantity += Number(transaction.quantity_kg || 0);
      current.count += 1;
      current.value += Number(transaction.total_amount || 0);

      map.set(material, current);
    });

    return Array.from(map.entries())
      .map(([material, data]) => ({
        material,
        ...data,
      }))
      .sort((a, b) => b.value - a.value);
  }, [filteredTransactions, materialNames]);

  const statusBreakdown = useMemo(() => {
    const map = new Map<string, number>();

    filteredTransactions.forEach((transaction) => {
      const status = transaction.status || "unknown";

      map.set(status, (map.get(status) || 0) + 1);
    });

    return Array.from(map.entries()).sort(
      (a, b) => b[1] - a[1]
    );
  }, [filteredTransactions]);

  function switchBusiness(nextBusinessId: string) {
    if (!businesses.some((business) => business.id === nextBusinessId)) {
      return;
    }

    router.push(
      `/dashboard/analytics?business_id=${encodeURIComponent(nextBusinessId)}`
    );
  }

  function downloadReport() {
    if (
      !canDownloadReports ||
      filteredTransactions.length === 0
    ) {
      return;
    }

    const headers = [
      "Transaction ID",
      "Transaction Date",
      "Material Name",
      "Quantity (kg)",
      "Price per kg (INR)",
      "Total Transaction Value (INR)",
      "Payment Status",
      "Delivery Status",
    ];

    const rows = filteredTransactions.map((transaction) => {
      const quantity = Number(transaction.quantity_kg || 0);
      const total = Number(transaction.total_amount || 0);

      return [
        transaction.id,
        new Date(transaction.created_at).toLocaleDateString("en-IN"),
        getMaterialName(transaction.material_id),
        quantity,
        quantity > 0 ? (total / quantity).toFixed(2) : "0.00",
        total.toFixed(2),
        transaction.payment_status,
        transaction.status,
      ];
    });

    const escapeCsv = (value: string | number) =>
      `"${String(value ?? "").replace(/"/g, '""')}"`;

    const csv = [headers, ...rows]
      .map((row) => row.map(escapeCsv).join(","))
      .join("\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `WasteWise_Analytics_${range}_${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  const selectedBusiness = businesses.find(
    (business) => business.id === businessId
  );

  return (
    <main className="mx-auto max-w-7xl space-y-7 p-5 !text-black sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold !text-black">
            Advanced Analytics
          </h1>
          <p className="mt-2 text-sm !text-black">
            Monitor transaction performance, payment health and
            material trends for your business.
          </p>
        </div>

        {canDownloadReports ? (
          <button
            onClick={downloadReport}
            disabled={loading || filteredTransactions.length === 0}
            className="rounded-lg bg-green-700 px-5 py-3 font-semibold text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Download CSV Report
          </button>
        ) : (
          <a
            href="/dashboard/plans"
            className="rounded-lg bg-gray-200 px-5 py-3 font-semibold text-gray-700 hover:bg-gray-300"
          >
            Upgrade to Download Reports
          </a>
        )}
      </div>

      {!loading && businesses.length > 0 && (
        <section className="rounded-xl border bg-white p-5 shadow-sm">
          <label
            htmlFor="analytics-business"
            className="mb-2 block text-sm font-semibold text-gray-700"
          >
            Select business / location
          </label>

          <select
            id="analytics-business"
            value={businessId}
            onChange={(event) => switchBusiness(event.target.value)}
            className="w-full rounded-lg border border-gray-300 bg-white p-3 text-black sm:max-w-md"
          >
            {businesses.map((business) => (
              <option key={business.id} value={business.id}>
                {business.business_name} ({business.business_type})
              </option>
            ))}
          </select>

          {selectedBusiness && (
            <p className="mt-2 text-xs text-gray-500">
              Showing analytics for {selectedBusiness.business_name}.
            </p>
          )}
        </section>
      )}

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-5 shadow-sm">
        <div>
          <h2 className="font-bold text-black">Reporting Period</h2>
          <p className="mt-1 text-xs text-gray-500">
            Choose the period for your analytics and CSV report.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {([
            ["30d", "30 Days"],
            ["90d", "90 Days"],
            ["6m", "6 Months"],
            ["12m", "12 Months"],
          ] as [DateRange, string][]).map(([value, label]) => (
            <button
              key={value}
              onClick={() => setRange(value)}
              className={`rounded-lg px-4 py-2 text-sm font-semibold ${
                range === value
                  ? "bg-emerald-700 text-white"
                  : "border bg-white text-gray-700 hover:bg-gray-100"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {loading && (
        <p className="py-8 text-center text-black">
          Loading analytics...
        </p>
      )}

      {error && (
        <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-red-700">
          {error}
        </div>
      )}

      {!loading && !error && (
        <>
          {!businessId ? (
            <section className="rounded-xl border bg-white p-8 text-center">
              <h2 className="text-xl font-bold text-black">
                No business found
              </h2>
              <p className="mt-2 text-sm text-gray-600">
                Create a business profile before viewing analytics.
              </p>
              <a
                href="/onboarding/business"
                className="mt-4 inline-block rounded-lg bg-emerald-700 px-5 py-3 font-semibold text-white"
              >
                Create Business Profile
              </a>
            </section>
          ) : (
            <>
              <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  {
                    label: "Total Transactions",
                    value: number(totalTransactions),
                  },
                  {
                    label: "Waste Traded",
                    value: `${number(totalQuantity)} kg`,
                  },
                  {
                    label: "Transaction Value",
                    value: money(totalValue),
                  },
                  {
                    label: "Completed Transactions",
                    value: number(completedTransactions),
                  },
                ].map((card) => (
                  <div
                    key={card.label}
                    className="rounded-xl border bg-white p-5 shadow-sm"
                  >
                    <p className="text-sm text-black">{card.label}</p>
                    <h2 className="mt-2 text-3xl font-bold text-black">
                      {card.value}
                    </h2>
                  </div>
                ))}
              </section>

              <section className="rounded-xl border bg-white p-6 shadow-sm">
                <h2 className="mb-5 text-xl font-bold text-black">
                  Payment Overview
                </h2>

                <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                  {[
                    {
                      label: "Successful",
                      count: successfulPayments.length,
                      style: "bg-green-50",
                    },
                    {
                      label: "Pending",
                      count: pendingPayments.length,
                      style: "bg-yellow-50",
                    },
                    {
                      label: "Failed",
                      count: failedPayments.length,
                      style: "bg-red-50",
                    },
                    {
                      label: "Not Started",
                      count: notStartedPayments.length,
                      style: "bg-gray-100",
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className={`rounded-lg p-4 ${item.style}`}
                    >
                      <p className="text-sm text-black">{item.label}</p>
                      <p className="mt-1 text-2xl font-bold text-black">
                        {item.count}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="mt-5 border-t pt-4">
                  <p className="text-sm text-black">
                    Total Successfully Paid
                  </p>
                  <p className="mt-1 text-2xl font-bold text-black">
                    {money(paidValue)}
                  </p>
                </div>
              </section>

              {canViewAdvancedAnalytics ? (
                <>
                  <section className="space-y-4">
                    <div>
                      <h2 className="text-xl font-bold text-black">
                        Performance Indicators
                      </h2>
                      <p className="mt-1 text-sm text-gray-600">
                        Calculated from transactions in the selected period.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      {[
                        {
                          label: "Average Transaction Value",
                          value: money(averageTransactionValue),
                        },
                        {
                          label: "Average Price per kg",
                          value: money(averagePricePerKg),
                        },
                        {
                          label: "Completion Rate",
                          value: percentage(completionRate),
                        },
                        {
                          label: "Payment Success Rate",
                          value: percentage(paymentSuccessRate),
                        },
                      ].map((item) => (
                        <div
                          key={item.label}
                          className="rounded-xl border bg-white p-5 shadow-sm"
                        >
                          <p className="text-sm text-gray-600">
                            {item.label}
                          </p>
                          <p className="mt-2 text-2xl font-bold text-black">
                            {item.value}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="rounded-xl border bg-white p-6 shadow-sm">
                    <h2 className="text-xl font-bold text-black">
                      Transaction Trends
                    </h2>
                    <p className="mt-1 text-sm text-gray-600">
                      Transaction value and volume across the selected period.
                    </p>

                    {trendData.length === 0 ? (
                      <p className="py-8 text-center text-gray-600">
                        No transaction data available for this period.
                      </p>
                    ) : (
                      <div className="mt-6 space-y-5">
                        {trendData.map((item) => (
                          <div key={item.label}>
                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-black">
                                {item.label}
                              </span>
                              <span className="text-xs text-gray-600">
                                {item.count} transactions ·{" "}
                                {number(item.quantity)} kg ·{" "}
                                {money(item.value)}
                              </span>
                            </div>

                            <div className="h-3 overflow-hidden rounded-full bg-gray-200">
                              <div
                                className="h-full rounded-full bg-emerald-600"
                                style={{
                                  width: `${
                                    (item.value / maxTrendValue) * 100
                                  }%`,
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                    <div className="rounded-xl border bg-white p-6 shadow-sm">
                      <h2 className="mb-5 text-xl font-bold text-black">
                        Transaction Status Breakdown
                      </h2>

                      {statusBreakdown.length === 0 ? (
                        <p className="py-5 text-center text-gray-600">
                          No transaction statuses available.
                        </p>
                      ) : (
                        <div className="space-y-4">
                          {statusBreakdown.map(([status, count]) => (
                            <div key={status}>
                              <div className="mb-1 flex justify-between gap-3 text-sm">
                                <span className="font-medium capitalize text-black">
                                  {status.replaceAll("_", " ")}
                                </span>
                                <span className="text-gray-600">
                                  {count} (
                                  {percentage(
                                    totalTransactions > 0
                                      ? (count / totalTransactions) * 100
                                      : 0
                                  )}
                                  )
                                </span>
                              </div>
                              <div className="h-2 overflow-hidden rounded-full bg-gray-200">
                                <div
                                  className="h-full rounded-full bg-emerald-600"
                                  style={{
                                    width: `${
                                      totalTransactions > 0
                                        ? (count / totalTransactions) * 100
                                        : 0
                                    }%`,
                                  }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border bg-white p-6 shadow-sm">
                      <h2 className="mb-5 text-xl font-bold text-black">
                        Payment Performance
                      </h2>

                      <div className="space-y-4">
                        <div className="rounded-lg bg-green-50 p-4">
                          <p className="text-sm text-gray-700">
                            Successful payment value
                          </p>
                          <p className="mt-1 text-2xl font-bold text-green-800">
                            {money(paidValue)}
                          </p>
                        </div>

                        <div className="rounded-lg bg-yellow-50 p-4">
                          <p className="text-sm text-gray-700">
                            Payments awaiting confirmation
                          </p>
                          <p className="mt-1 text-2xl font-bold text-yellow-800">
                            {pendingPayments.length}
                          </p>
                        </div>

                        <div className="rounded-lg bg-red-50 p-4">
                          <p className="text-sm text-gray-700">
                            Failed payments
                          </p>
                          <p className="mt-1 text-2xl font-bold text-red-800">
                            {failedPayments.length}
                          </p>
                        </div>
                      </div>
                    </div>
                  </section>

                  <section className="rounded-xl border bg-white p-6 shadow-sm">
                    <h2 className="mb-5 text-xl font-bold text-black">
                      Material-wise Performance
                    </h2>

                    {materialPerformance.length === 0 ? (
                      <p className="py-5 text-center text-gray-600">
                        No material transactions available.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[650px] text-left text-sm">
                          <thead>
                            <tr className="border-b bg-gray-100">
                              <th className="p-3 font-semibold text-black">
                                Material
                              </th>
                              <th className="p-3 font-semibold text-black">
                                Quantity (kg)
                              </th>
                              <th className="p-3 font-semibold text-black">
                                Transactions
                              </th>
                              <th className="p-3 font-semibold text-black">
                                Transaction Value
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {materialPerformance.map((item) => (
                              <tr
                                key={item.material}
                                className="border-b last:border-0"
                              >
                                <td className="p-3 text-black">
                                  {item.material}
                                </td>
                                <td className="p-3 text-black">
                                  {number(item.quantity)}
                                </td>
                                <td className="p-3 text-black">
                                  {item.count}
                                </td>
                                <td className="p-3 text-black">
                                  {money(item.value)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </>
              ) : (
                <section className="rounded-xl border border-dashed border-emerald-400 bg-emerald-50 p-7">
                  <h2 className="text-xl font-bold text-emerald-900">
                    Unlock Advanced Analytics
                  </h2>
                  <p className="mt-2 text-sm text-emerald-800">
                    Access transaction trends, performance indicators,
                    payment analysis, status breakdowns and material
                    performance with an eligible subscription.
                  </p>
                  <a
                    href="/dashboard/plans"
                    className="mt-4 inline-block rounded-lg bg-emerald-700 px-5 py-3 font-semibold text-white hover:bg-emerald-800"
                  >
                    View Plans
                  </a>
                </section>
              )}

              <section className="rounded-xl border bg-white p-6 shadow-sm">
                <h2 className="mb-5 text-xl font-bold text-black">
                  Recent Payment Activity
                </h2>

                {filteredTransactions.length === 0 ? (
                  <p className="py-5 text-center text-gray-600">
                    No transactions available for this period.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {filteredTransactions.slice(0, 5).map((transaction) => (
                      <div
                        key={transaction.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4"
                      >
                        <div className="min-w-0">
                          <p className="break-all font-medium text-black">
                            Transaction: {transaction.id}
                          </p>
                          <p className="mt-1 text-sm text-gray-600">
                            {getMaterialName(transaction.material_id)} ·{" "}
                            {new Date(
                              transaction.created_at
                            ).toLocaleDateString("en-IN")}
                          </p>
                        </div>

                        <div className="text-right">
                          <p className="font-semibold text-black">
                            {money(
                              Number(transaction.total_amount || 0)
                            )}
                          </p>
                          <span
                            className={`mt-1 inline-block rounded-full px-3 py-1 text-xs font-semibold ${
                              transaction.payment_status === "success"
                                ? "bg-green-100 text-green-800"
                                : transaction.payment_status === "failed"
                                  ? "bg-red-100 text-red-800"
                                  : transaction.payment_status === "pending"
                                    ? "bg-yellow-100 text-yellow-800"
                                    : "bg-gray-100 text-gray-800"
                            }`}
                          >
                            {transaction.payment_status || "not_started"}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <PredictiveAnalyticsClient
                businessId={businessId}
                hasAccess={canViewPredictiveAnalytics}
              />
            </>
          )}
        </>
      )}
    </main>
  );
}
