
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";

type Offer = {
  id: string;
  material_id: string;
  quantity_kg: number;
  price_per_kg: number;
  message: string | null;
  status: string;
  transactionExists: boolean | null;
};

export default function GeneratorOffersPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();

  const [offers, setOffers] = useState<Offer[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [updating, setUpdating] = useState("");

  const loadOffers = useCallback(async () => {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      router.replace("/login");
      return;
    }

    setLoading(true);

    const { data: myMaterials, error: materialError } = await supabase
      .from("materials")
      .select("id")
      .eq("created_by", user.id);

    if (materialError) {
      setNotice("Material lookup failed: " + materialError.message);
      setLoading(false);
      return;
    }

    const materialIds = (myMaterials || []).map((item) => item.id);

    if (materialIds.length === 0) {
      setOffers([]);
      setNotice("No materials found for this Generator account.");
      setLoading(false);
      return;
    }

    const { data, error } = await supabase
      .from("offers")
      .select("id, material_id, quantity_kg, price_per_kg, message, status")
      .in("material_id", materialIds)
      .order("created_at", { ascending: false });

    if (error) {
      setOffers([]);
      setNotice("Offer lookup failed: " + error.message);
      setLoading(false);
      return;
    }

    const fetchedOffers = data || [];

    const acceptedOfferIds = fetchedOffers
      .filter((offer) => offer.status === "accepted")
      .map((offer) => offer.id);

    let transactionLookupFailed = false;
    let transactionOfferIds = new Set<string>();

    if (acceptedOfferIds.length > 0) {
      const { data: transactions, error: transactionError } =
        await supabase
          .from("transactions")
          .select("offer_id")
          .in("offer_id", acceptedOfferIds);

      if (transactionError) {
        transactionLookupFailed = true;
      } else {
        transactionOfferIds = new Set(
          (transactions || []).map((transaction) => transaction.offer_id)
        );
      }
    }

    const updatedOffers: Offer[] = fetchedOffers.map((offer) => ({
      ...offer,
      transactionExists:
        offer.status !== "accepted"
          ? false
          : transactionLookupFailed
            ? null
            : transactionOfferIds.has(offer.id),
    }));

    setOffers(updatedOffers);

    if (transactionLookupFailed) {
      setNotice(
        "Offers loaded, but transaction status could not be verified. Please check your Transactions page."
      );
    } else {
      setNotice("");
    }

    setLoading(false);
  }, [supabase, router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadOffers();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadOffers]);

  async function acceptOffer(id: string) {
    setUpdating(id);
    setNotice("");

    const { data, error } = await supabase.rpc(
      "accept_wastewise_offer",
      {
        p_offer_id: id,
      }
    );

    if (error) {
      setUpdating("");
      setNotice("Transaction failed: " + error.message);
      return;
    }

    setNotice(
      `Success! Transaction created or already exists. Transaction ID: ${data}`
    );

    await loadOffers();
    setUpdating("");
  }

  async function rejectOffer(id: string) {
    setUpdating(id);
    setNotice("");

    const { error } = await supabase
      .from("offers")
      .update({ status: "rejected" })
      .eq("id", id)
      .eq("status", "pending");

    setUpdating("");

    if (error) {
      setNotice("Could not reject offer: " + error.message);
      return;
    }

    setNotice("Offer rejected successfully.");

    await loadOffers();
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#f3f7f4",
        color: "#172b23",
        padding: "35px 20px",
      }}
    >
      <div style={{ maxWidth: 1100, margin: "auto" }}>
        <Link
          href="/dashboard/generator"
          style={{ color: "#176b43" }}
        >
          ← Back to Generator Dashboard
        </Link>

        <h1
          style={{
            fontSize: 29,
            fontWeight: 800,
            marginTop: 25,
          }}
        >
          Incoming Offers
        </h1>

        <p style={{ color: "#64748b", marginTop: 8 }}>
          Review commercial offers submitted by recyclers for your materials.
        </p>

        {notice && (
          <div
            style={{
              marginTop: 18,
              padding: 14,
              background:
                notice.startsWith("Transaction failed") ||
                notice.startsWith("Could not") ||
                notice.includes("lookup failed") ||
                notice.includes("could not be verified")
                  ? "#fee2e2"
                  : "#e8f1eb",
              borderRadius: 8,
              color:
                notice.startsWith("Transaction failed") ||
                notice.startsWith("Could not") ||
                notice.includes("lookup failed") ||
                notice.includes("could not be verified")
                  ? "#b91c1c"
                  : "#176b43",
              overflowWrap: "anywhere",
              fontSize: 13,
            }}
          >
            {notice}
          </div>
        )}

        {loading ? (
          <p style={{ marginTop: 25 }}>Loading offers...</p>
        ) : offers.length === 0 ? (
          <div
            style={{
              background: "white",
              padding: 25,
              borderRadius: 12,
              marginTop: 25,
            }}
          >
            No offers have been received yet.
          </div>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
              gap: 18,
              marginTop: 25,
            }}
          >
            {offers.map((offer) => (
              <div
                key={offer.id}
                style={{
                  background: "white",
                  padding: 23,
                  borderRadius: 13,
                  border: "1px solid #e2e8f0",
                }}
              >
                <span
                  style={{
                    background:
                      offer.status === "pending"
                        ? "#fef3c7"
                        : offer.status === "accepted"
                          ? "#dcfce7"
                          : "#fee2e2",
                    color:
                      offer.status === "pending"
                        ? "#92400e"
                        : offer.status === "accepted"
                          ? "#166534"
                          : "#991b1b",
                    padding: "5px 10px",
                    borderRadius: 20,
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  {offer.status.toUpperCase()}
                </span>

                <h2
                  style={{
                    fontSize: 19,
                    fontWeight: 700,
                    marginTop: 17,
                  }}
                >
                  Recycler Offer
                </h2>

                <div style={{ lineHeight: 2, marginTop: 15 }}>
                  <p>
                    <strong>Quantity offered:</strong>{" "}
                    {Number(offer.quantity_kg).toLocaleString("en-IN")} kg
                  </p>

                  <p>
                    <strong>Offer price:</strong> ₹
                    {Number(offer.price_per_kg).toLocaleString("en-IN")}/kg
                  </p>

                  <p>
                    <strong>Total offer value:</strong> ₹
                    {(
                      Number(offer.quantity_kg) *
                      Number(offer.price_per_kg)
                    ).toLocaleString("en-IN")}
                  </p>
                </div>

                {offer.message && (
                  <p
                    style={{
                      background: "#f3f7f4",
                      padding: 12,
                      borderRadius: 8,
                      marginTop: 12,
                      color: "#475569",
                    }}
                  >
                    &ldquo;{offer.message}&rdquo;
                  </p>
                )}

                {offer.status === "pending" && (
                  <div
                    style={{
                      display: "flex",
                      gap: 10,
                      marginTop: 20,
                    }}
                  >
                    <button
                      disabled={updating === offer.id}
                      onClick={() => acceptOffer(offer.id)}
                      style={{
                        flex: 1,
                        padding: 11,
                        border: 0,
                        borderRadius: 8,
                        background: "#176b43",
                        color: "white",
                        cursor: "pointer",
                        opacity: updating === offer.id ? 0.6 : 1,
                      }}
                    >
                      {updating === offer.id ? "Processing..." : "Accept"}
                    </button>

                    <button
                      disabled={updating === offer.id}
                      onClick={() => rejectOffer(offer.id)}
                      style={{
                        flex: 1,
                        padding: 11,
                        border: "1px solid #dc2626",
                        borderRadius: 8,
                        background: "white",
                        color: "#dc2626",
                        cursor: "pointer",
                      }}
                    >
                      Reject
                    </button>
                  </div>
                )}

                {offer.status === "accepted" &&
                  offer.transactionExists === false && (
                    <div style={{ marginTop: 20 }}>
                      <button
                        disabled={updating === offer.id}
                        onClick={() => acceptOffer(offer.id)}
                        style={{
                          width: "100%",
                          padding: 11,
                          border: 0,
                          borderRadius: 8,
                          background: "#176b43",
                          color: "white",
                          cursor: "pointer",
                          opacity: updating === offer.id ? 0.6 : 1,
                        }}
                      >
                        {updating === offer.id
                          ? "Processing..."
                          : "Complete Missing Transaction"}
                      </button>
                    </div>
                  )}

                {offer.status === "accepted" &&
                  offer.transactionExists === true && (
                    <p
                      style={{
                        marginTop: 20,
                        padding: 11,
                        borderRadius: 8,
                        background: "#dcfce7",
                        color: "#166534",
                        fontWeight: 600,
                        textAlign: "center",
                        fontSize: 13,
                      }}
                    >
                      ✓ Transaction recorded
                    </p>
                  )}

                {offer.status === "accepted" &&
                  offer.transactionExists === null && (
                    <button
                      disabled
                      style={{
                        width: "100%",
                        marginTop: 20,
                        padding: 11,
                        border: "1px solid #cbd5e1",
                        borderRadius: 8,
                        background: "#f1f5f9",
                        color: "#64748b",
                        cursor: "not-allowed",
                      }}
                    >
                      Unable to verify transaction
                    </button>
                  )}
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
