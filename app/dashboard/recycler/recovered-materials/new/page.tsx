
"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";

export default function NewRecoveredMaterialPage() {
  const router = useRouter();

  const [materialName, setMaterialName] = useState("");
  const [polymerType, setPolymerType] = useState("HDPE");
  const [quantity, setQuantity] = useState("");
  const [quality, setQuality] = useState("Good");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [availableFrom, setAvailableFrom] = useState("");
  const [price, setPrice] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    try {
      const supabase = createClient();

      // 1. Verify logged-in user
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Please log in again.");
      }

      // 2. Verify that the account has the recycler role
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (profileError || profile?.role !== "recycler") {
        throw new Error(
          "Only recycler accounts can publish recovered materials."
        );
      }

      // 3. Fetch the currently selected business
      const activeBusinessResponse = await fetch(
        "/api/business/locations/active-location",
        { cache: "no-store" }
      );

      const activeBusinessResult = await activeBusinessResponse.json();

      if (
        !activeBusinessResponse.ok ||
        !activeBusinessResult.activeBusiness
      ) {
        throw new Error(
          activeBusinessResult.error ||
            "Could not identify the active business. Please select your recycler business."
        );
      }

      const business = activeBusinessResult.activeBusiness;

      // 4. Ensure the selected business is a recycler business
      if (business.business_type !== "recycler") {
        throw new Error(
          "The selected business is not a recycler business. Please select a recycler business from the Active Location switcher."
        );
      }

      // 5. Validate quantity and price
      if (!materialName.trim()) {
        throw new Error("Please enter the material name.");
      }

      if (!quantity || Number(quantity) <= 0) {
        throw new Error("Quantity must be greater than zero.");
      }

      if (price && Number(price) < 0) {
        throw new Error("Price cannot be negative.");
      }

      // 6. Publish recovered material under the active recycler business
      const { error: insertError } = await supabase
        .from("materials")
        .insert({
          business_id: business.id,
          created_by: user.id,
          listing_type: "recovered_material",
          material_name: materialName.trim(),
          polymer_type: polymerType,
          quantity_kg: Number(quantity),
          quality,
          city: city.trim(),
          state: state.trim(),
          available_from: availableFrom || null,
          indicative_price_per_kg: price ? Number(price) : null,
          status: "active",
        });

      if (insertError) {
        throw new Error(insertError.message);
      }

      setMessage("Recovered material published successfully!");

      setTimeout(() => {
        router.push("/dashboard/recycler");
        router.refresh();
      }, 1200);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  const inputStyle = {
    width: "100%",
    padding: "12px",
    border: "1px solid #d1d5db",
    borderRadius: "8px",
    marginTop: "6px",
    color: "#111827",
    background: "#ffffff",
  } as const;

  const labelStyle = {
    display: "block",
    fontWeight: 600,
    fontSize: "14px",
    color: "#374151",
    marginBottom: "16px",
  } as const;

  return (
    <main className="min-h-screen bg-slate-50 p-6 md:p-10">
      <div className="mx-auto max-w-3xl">
        <button
          type="button"
          onClick={() => router.push("/dashboard/recycler")}
          className="mb-6 text-sm font-semibold text-emerald-700"
        >
          ← Back to Recycler Dashboard
        </button>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-9">
          <div className="mb-8">
            <p className="text-sm font-semibold uppercase tracking-wider text-emerald-700">
              WasteWise Marketplace
            </p>

            <h1 className="mt-2 text-3xl font-bold text-slate-900">
              Publish Recovered Material
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              List processed and recovered plastic material for manufacturers
              and buyers.
            </p>
          </div>

          <form onSubmit={handleSubmit}>
            <label style={labelStyle}>
              Material Name
              <input
                style={inputStyle}
                value={materialName}
                onChange={(e) => setMaterialName(e.target.value)}
                placeholder="e.g. Recycled HDPE Pellets"
                required
              />
            </label>

            <label style={labelStyle}>
              Polymer Type
              <select
                style={inputStyle}
                value={polymerType}
                onChange={(e) => setPolymerType(e.target.value)}
                required
              >
                <option value="HDPE">HDPE</option>
                <option value="LDPE">LDPE</option>
                <option value="LLDPE">LLDPE</option>
                <option value="PET">PET</option>
                <option value="PP">PP</option>
                <option value="PVC">PVC</option>
                <option value="PS">PS</option>
                <option value="Other">Other</option>
              </select>
            </label>

            <label style={labelStyle}>
              Quantity Available (kg)
              <input
                style={inputStyle}
                type="number"
                min="1"
                step="0.01"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="e.g. 1500"
                required
              />
            </label>

            <label style={labelStyle}>
              Material Quality
              <select
                style={inputStyle}
                value={quality}
                onChange={(e) => setQuality(e.target.value)}
              >
                <option value="Premium">Premium</option>
                <option value="Good">Good</option>
                <option value="Standard">Standard</option>
                <option value="Industrial Grade">Industrial Grade</option>
              </select>
            </label>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <label style={labelStyle}>
                City
                <input
                  style={inputStyle}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="City"
                  required
                />
              </label>

              <label style={labelStyle}>
                State
                <input
                  style={inputStyle}
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  placeholder="State"
                  required
                />
              </label>
            </div>

            <label style={labelStyle}>
              Available From
              <input
                style={inputStyle}
                type="date"
                value={availableFrom}
                onChange={(e) => setAvailableFrom(e.target.value)}
              />
            </label>

            <label style={labelStyle}>
              Indicative Selling Price (₹ per kg)
              <input
                style={inputStyle}
                type="number"
                min="0"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="e.g. 45"
              />
            </label>

            {message && (
              <div className="mb-5 rounded-lg bg-slate-100 p-3 text-sm font-medium text-slate-800">
                {message}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-emerald-700 px-5 py-3 font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {loading ? "Publishing..." : "Publish Recovered Material"}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
