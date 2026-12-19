
"use client";

import { useCallback, useEffect, useState } from "react";
import Script from "next/script";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";

type Transaction = {
  id: string;
  material_id: string;
  seller_business_id: string;
  buyer_business_id: string;
  quantity_kg: number | string;
  agreed_price_per_kg: number | string;
  total_amount: number | string | null;
  payment_status: string;
  status: string;
  created_at: string;
};

type Business = {
  id: string;
  business_name: string;
  business_type: string;
};

declare global {
  interface Window {
    Cashfree?: (options: { mode: string }) => {
      checkout: (options: {
        paymentSessionId: string;
        redirectTarget: string;
      }) => Promise<unknown>;
    };
  }
}

export default function TransactionsPage() {
  const router = useRouter();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [businessId, setBusinessId] = useState("");
  const [loading, setLoading] = useState(true);
  const [payingId, setPayingId] = useState("");
  const [updatingId, setUpdatingId] = useState("");
  const [message, setMessage] = useState("");

  const loadTransactions = useCallback(async () => {
    setLoading(true);
    setMessage("");

    const supabase = createClient();

    const { data: userData, error: authError } =
      await supabase.auth.getUser();

    if (authError || !userData.user) {
      setMessage("Please log in to view transactions.");
      setLoading(false);
      return;
    }

    const { data: businessData, error: businessError } = await supabase
      .from("businesses")
      .select("id, business_name, business_type")
      .eq("owner_user_id", userData.user.id)
      .order("created_at", { ascending: true });

    if (businessError || !businessData?.length) {
      setMessage(businessError?.message || "No business account found.");
      setLoading(false);
      return;
    }

    const businessList = businessData as Business[];
    setBusinesses(businessList);

    const params = new URLSearchParams(window.location.search);
    const requestedBusinessId = params.get("business_id");

    const selectedBusiness =
      businessList.find((business) => business.id === requestedBusinessId) ||
      businessList[0];

    setBusinessId(selectedBusiness.id);

    const { data, error } = await supabase
      .from("transactions")
      .select(
        "id, material_id, seller_business_id, buyer_business_id, quantity_kg, agreed_price_per_kg, total_amount, payment_status, status, created_at"
      )
      .or(
        `seller_business_id.eq.${selectedBusiness.id},buyer_business_id.eq.${selectedBusiness.id}`
      )
      .order("created_at", { ascending: false });

    if (error) {
      setMessage(error.message);
      setTransactions([]);
    } else {
      setTransactions((data || []) as Transaction[]);
    }

    setLoading(false);
  }, []);

  const verifyPayment = useCallback(
    async (orderId: string) => {
      try {
        const response = await fetch("/api/payments/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderId }),
        });

        const result = await response.json();

        if (!response.ok) {
          setMessage(result.error || "Payment verification failed.");
        } else if (result.status === "success") {
          setMessage("Payment successful and verified!");
        } else {
          setMessage(
            "Payment is not yet confirmed. Please refresh shortly."
          );
        }

        await loadTransactions();
      } catch {
        setMessage("Could not verify payment. Please refresh and try again.");
      }
    },
    [loadTransactions]
  );

  useEffect(() => {
    void loadTransactions();
  }, [loadTransactions]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get("cashfree_order_id");

    if (orderId) {
      void verifyPayment(orderId);

      params.delete("cashfree_order_id");

      const remainingQuery = params.toString();

      window.history.replaceState(
        {},
        "",
        remainingQuery
          ? `${window.location.pathname}?${remainingQuery}`
          : window.location.pathname
      );
    }
  }, [verifyPayment]);

  function switchBusiness(nextBusinessId: string) {
    setBusinessId(nextBusinessId);
    router.push(
      `/dashboard/transactions?business_id=${encodeURIComponent(nextBusinessId)}`
    );
  }

  async function payNow(transactionId: string) {
    setPayingId(transactionId);
    setMessage("");

    try {
      const response = await fetch("/api/payments/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transactionId }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not create payment order.");
      }

      if (!window.Cashfree) {
        throw new Error("Cashfree checkout is still loading. Try again.");
      }

      const cashfree = window.Cashfree({ mode: "sandbox" });

      await cashfree.checkout({
        paymentSessionId: result.paymentSessionId,
        redirectTarget: "_self",
      });
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Payment could not be started."
      );
    } finally {
      setPayingId("");
    }
  }

  async function updateStatus(id: string, status: string) {
    setUpdatingId(id);
    setMessage("");

    const supabase = createClient();

    const { error } = await supabase
      .from("transactions")
      .update({ status })
      .eq("id", id)
      .or(
        `seller_business_id.eq.${businessId},buyer_business_id.eq.${businessId}`
      );

    if (error) {
      setMessage(error.message);
    } else {
      setMessage("Transaction status updated.");
      await loadTransactions();
    }

    setUpdatingId("");
  }

  const totalValue = transactions.reduce(
    (sum, item) => sum + Number(item.total_amount || 0),
    0
  );

  const totalQuantity = transactions.reduce(
    (sum, item) => sum + Number(item.quantity_kg || 0),
    0
  );

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6 !text-black">
      <Script
        src="https://sdk.cashfree.com/js/v3/cashfree.js"
        strategy="afterInteractive"
      />

      <div>
        <h1 className="text-2xl font-bold">Transactions</h1>
        <p className="mt-1 text-sm text-black">
          Track your marketplace transactions and payments.
        </p>
      </div>

      {!loading && businesses.length > 0 && (
        <div className="rounded-xl border bg-white p-4">
          <label className="mb-2 block text-sm font-semibold text-gray-700">
            Select business / location
          </label>

          <select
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
        </div>
      )}

      {message && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
          {message}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border p-4">
          <p className="text-sm text-black">Total transactions</p>
          <p className="mt-2 text-2xl font-bold">{transactions.length}</p>
        </div>

        <div className="rounded-xl border p-4">
          <p className="text-sm text-black">Total quantity</p>
          <p className="mt-2 text-2xl font-bold">
            {totalQuantity.toLocaleString("en-IN")} kg
          </p>
        </div>

        <div className="rounded-xl border p-4">
          <p className="text-sm text-black">Total transaction value</p>
          <p className="mt-2 text-2xl font-bold">
            ₹{totalValue.toLocaleString("en-IN")}
          </p>
        </div>
      </div>

      {loading ? (
        <p>Loading transactions...</p>
      ) : transactions.length === 0 ? (
        <div className="rounded-xl border p-8 text-center text-black">
          No transactions found for this business.
        </div>
      ) : (
        <div className="space-y-4">
          {transactions.map((transaction) => {
            const isBuyer =
              transaction.buyer_business_id === businessId;

            return (
              <div
                key={transaction.id}
                className="space-y-4 rounded-xl border p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">
                      Transaction #{transaction.id.slice(0, 8)}
                    </p>
                    <p className="mt-1 text-xs text-black">
                      {new Date(transaction.created_at).toLocaleString("en-IN")}
                    </p>
                  </div>

                  <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium">
                    {transaction.status.replaceAll("_", " ")}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <div>
                    <p className="text-xs text-black">Quantity</p>
                    <p className="font-semibold">
                      {Number(transaction.quantity_kg).toLocaleString("en-IN")} kg
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-black">Price per kg</p>
                    <p className="font-semibold">
                      ₹
                      {Number(
                        transaction.agreed_price_per_kg
                      ).toLocaleString("en-IN")}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-black">Total amount</p>
                    <p className="font-semibold">
                      ₹
                      {Number(
                        transaction.total_amount || 0
                      ).toLocaleString("en-IN")}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-black">Payment status</p>
                    <p className="font-semibold capitalize">
                      {transaction.payment_status.replaceAll("_", " ")}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 border-t pt-4">
                  {isBuyer && transaction.payment_status !== "success" && (
                    <button
                      onClick={() => void payNow(transaction.id)}
                      disabled={payingId === transaction.id}
                      className="rounded-lg bg-green-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      {payingId === transaction.id
                        ? "Starting payment..."
                        : "Pay Now"}
                    </button>
                  )}

                  {transaction.payment_status === "success" && (
                    <span className="text-sm font-semibold text-green-700">
                      ✓ Payment verified
                    </span>
                  )}

                  <label className="flex items-center gap-2 text-sm">
                    Delivery status:
                    <select
                      value={transaction.status}
                      disabled={updatingId === transaction.id}
                      onChange={(event) =>
                        void updateStatus(transaction.id, event.target.value)
                      }
                      className="rounded-lg border p-2"
                    >
                      <option value="confirmed">Confirmed</option>
                      <option value="pickup_scheduled">Pickup scheduled</option>
                      <option value="in_transit">In transit</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
