
"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";

type Material = {
  id: string;
  business_id: string;
  material_name: string;
  polymer_type: string;
  quantity_kg: number;
  quality: string | null;
  city: string;
  state: string;
  indicative_price_per_kg: number | null;
};

type ActiveBusiness = {
  id: string;
  business_name: string;
  business_type: string;
  city: string | null;
  state: string | null;
};

export default function MaterialDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [material, setMaterial] = useState<Material | null>(null);
  const [businessId, setBusinessId] = useState("");
  const [userId, setUserId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [price, setPrice] = useState("");
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadPage() {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
          router.replace("/login");
          return;
        }

        if (cancelled) return;

        setUserId(user.id);

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .single();

        if (profileError || profile?.role !== "recycler") {
          router.replace("/dashboard");
          return;
        }

        // Retrieve the currently selected Enterprise business location.
        const response = await fetch(
          "/api/business/locations/active-location",
          {
            method: "GET",
            cache: "no-store",
            credentials: "include",
          }
        );

        const contentType = response.headers.get("content-type") || "";

        if (!response.ok || !contentType.includes("application/json")) {
          throw new Error("Could not retrieve your active business location.");
        }

        const locationData = await response.json();
        const business: ActiveBusiness | null =
          locationData.activeBusiness || null;

        if (!business) {
          if (!cancelled) {
            setNotice("Please complete your recycler business profile first.");
            setLoading(false);
          }
          return;
        }

        if (business.business_type !== "recycler") {
          if (!cancelled) {
            setNotice(
              "Your selected business location is not registered as a recycler. Switch to your recycler business location to submit an offer."
            );
            setLoading(false);
          }
          return;
        }

        if (cancelled) return;

        setBusinessId(business.id);

        // Load the public marketplace listing.
        const { data: item, error } = await supabase
          .from("materials")
          .select(
            "id, business_id, material_name, polymer_type, quantity_kg, quality, city, state, indicative_price_per_kg"
          )
          .eq("id", params.id)
          .eq("listing_type", "waste")
          .eq("status", "active")
          .single();

        if (error || !item) {
          if (!cancelled) {
            setNotice(
              "This material listing could not be found or is no longer active."
            );
            setLoading(false);
          }
          return;
        }

        if (item.business_id === business.id) {
          if (!cancelled) {
            setNotice(
              "You cannot submit an offer on your own business's listing."
            );
            setLoading(false);
          }
          return;
        }

        if (cancelled) return;

        setMaterial(item);
        setQuantity(String(item.quantity_kg));
        setPrice(
          item.indicative_price_per_kg != null
            ? String(item.indicative_price_per_kg)
            : ""
        );
        setLoading(false);
      } catch (error) {
        if (!cancelled) {
          setNotice(
            error instanceof Error
              ? error.message
              : "Something went wrong while loading the material."
          );
          setLoading(false);
        }
      }
    }

    void loadPage();

    return () => {
      cancelled = true;
    };
  }, [params.id, router, supabase]);

  async function submitOffer(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setNotice("");

    if (!material || !businessId || !userId) {
      setNotice("Your active recycler business could not be identified.");
      return;
    }

    const offeredQuantity = Number(quantity);
    const offeredPrice = Number(price);

    if (
      !Number.isFinite(offeredQuantity) ||
      offeredQuantity <= 0 ||
      offeredQuantity > Number(material.quantity_kg)
    ) {
      setNotice(
        "Enter a quantity greater than zero and no more than the available quantity."
      );
      return;
    }

    if (!Number.isFinite(offeredPrice) || offeredPrice < 0) {
      setNotice("Enter a valid price per kg.");
      return;
    }

    setSubmitting(true);

    const { error } = await supabase.from("offers").insert({
      material_id: material.id,
      offering_business_id: businessId,
      submitted_by: userId,
      quantity_kg: offeredQuantity,
      price_per_kg: offeredPrice,
      message: message.trim() || null,
      status: "pending",
    });

    setSubmitting(false);

    if (error) {
      setNotice(`Offer could not be submitted: ${error.message}`);
      return;
    }

    setNotice("Your offer has been submitted successfully!");
  }

  if (loading) {
    return <main style={{ padding: 40 }}>Loading material...</main>;
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#f3f7f4",
        padding: "35px 20px",
        color: "#172b23",
      }}
    >
      <div
        style={{
          maxWidth: 750,
          margin: "auto",
          background: "white",
          padding: 30,
          borderRadius: 15,
        }}
      >
        <a href="/dashboard/recycler" style={{ color: "#176b43" }}>
          ← Back to Recycler Dashboard
        </a>

        {material ? (
          <>
            <h1 style={{ fontSize: 27, fontWeight: 800, marginTop: 25 }}>
              {material.material_name}
            </h1>

            <div
              style={{
                background: "#f3f7f4",
                padding: 20,
                borderRadius: 10,
                marginTop: 20,
                lineHeight: 2,
              }}
            >
              <p>
                <strong>Polymer:</strong> {material.polymer_type}
              </p>
              <p>
                <strong>Available quantity:</strong>{" "}
                {Number(material.quantity_kg).toLocaleString("en-IN")} kg
              </p>
              <p>
                <strong>Quality:</strong> {material.quality || "Not specified"}
              </p>
              <p>
                <strong>Location:</strong> {material.city}, {material.state}
              </p>
              <p>
                <strong>Indicative price:</strong>{" "}
                {material.indicative_price_per_kg != null
                  ? `₹${Number(material.indicative_price_per_kg).toLocaleString("en-IN")}/kg`
                  : "Not specified"}
              </p>
            </div>

            <h2 style={{ fontSize: 21, fontWeight: 700, marginTop: 30 }}>
              Submit Commercial Offer
            </h2>

            <form onSubmit={submitOffer}>
              <label style={{ display: "block", marginTop: 18 }}>
                Quantity you want to purchase (kg)
                <input
                  type="number"
                  min="0.01"
                  max={material.quantity_kg}
                  step="0.01"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  style={inputStyle}
                />
              </label>

              <label style={{ display: "block", marginTop: 18 }}>
                Your offered price per kg (₹)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  style={inputStyle}
                />
              </label>

              <label style={{ display: "block", marginTop: 18 }}>
                Message to generator (optional)
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Add collection details or other commercial terms..."
                  rows={4}
                  style={inputStyle}
                />
              </label>

              {notice && (
                <p
                  style={{
                    marginTop: 18,
                    color: notice.includes("successfully")
                      ? "#15803d"
                      : "#dc2626",
                  }}
                >
                  {notice}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                style={{
                  width: "100%",
                  marginTop: 24,
                  padding: 14,
                  background: "#176b43",
                  color: "white",
                  border: 0,
                  borderRadius: 9,
                  fontWeight: 700,
                  cursor: submitting ? "not-allowed" : "pointer",
                }}
              >
                {submitting ? "Submitting..." : "Submit Offer"}
              </button>
            </form>
          </>
        ) : (
          <p style={{ marginTop: 25 }}>{notice}</p>
        )}
      </div>
    </main>
  );
}

const inputStyle = {
  display: "block",
  width: "100%",
  padding: 12,
  marginTop: 7,
  border: "1px solid #d1d5db",
  borderRadius: 8,
  background: "white",
  color: "#111827",
} as const;
