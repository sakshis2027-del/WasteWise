
"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase-browser";

type Material = {
  id: string;
  business_id: string;
  material_name: string;
  polymer_type: string;
  quantity_kg: number;
  quality: string | null;
  city: string | null;
  state: string | null;
  indicative_price_per_kg: number | null;
};

type Business = {
  id: string;
  business_name: string;
};

export default function BuyerMaterialPage() {
  const params = useParams();
  const router = useRouter();
  const materialId = params.id as string;

  const [material, setMaterial] = useState<Material | null>(null);
  const [seller, setSeller] = useState<Business | null>(null);
  const [quantity, setQuantity] = useState("");
  const [price, setPrice] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    async function loadMaterial() {
      const supabase = createClient();

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace("/login");
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (profile?.role !== "buyer") {
        router.replace("/login");
        return;
      }

      const { data: materialData, error: materialError } = await supabase
        .from("materials")
        .select("*")
        .eq("id", materialId)
        .eq("listing_type", "recovered_material")
        .eq("status", "active")
        .single();

      if (materialError || !materialData) {
        setError("This recovered material listing is unavailable.");
        setLoading(false);
        return;
      }

      const { data: businessData } = await supabase
        .from("businesses")
        .select("id, business_name")
        .eq("id", materialData.business_id)
        .single();

      if (!businessData) {
        setError("Recycler business information could not be loaded.");
        setLoading(false);
        return;
      }

      setMaterial(materialData);
      setSeller(businessData);
      setQuantity(String(materialData.quantity_kg));
      setPrice(
        materialData.indicative_price_per_kg != null
          ? String(materialData.indicative_price_per_kg)
          : ""
      );
      setLoading(false);
    }

    loadMaterial();
  }, [materialId, router]);

  async function submitOffer(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!material || !seller) return;

    const quantityValue = Number(quantity);
    const priceValue = Number(price);

    if (
      !Number.isFinite(quantityValue) ||
      !Number.isFinite(priceValue) ||
      quantityValue <= 0 ||
      priceValue < 0
    ) {
      setError("Enter a valid quantity and price.");
      return;
    }

    if (quantityValue > Number(material.quantity_kg)) {
      setError("Your offer quantity cannot exceed the available quantity.");
      return;
    }

    setSubmitting(true);

    const supabase = createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      router.replace("/login");
      return;
    }

    const { data: buyerBusiness, error: businessError } = await supabase
      .from("businesses")
      .select("id, business_type")
      .eq("owner_user_id", user.id)
      .single();

    if (businessError || !buyerBusiness || buyerBusiness.business_type !== "buyer") {
      setError("Your Buyer business profile could not be verified.");
      setSubmitting(false);
      return;
    }

    const { error: offerError } = await supabase.from("offers").insert({
      material_id: material.id,
      offering_business_id: buyerBusiness.id,
      submitted_by: user.id,
      quantity_kg: quantityValue,
      price_per_kg: priceValue,
      message: message.trim() || null,
      status: "pending",
    });

    if (offerError) {
      setError(offerError.message);
      setSubmitting(false);
      return;
    }

    setSuccess("Your purchase offer has been submitted successfully.");
    setSubmitting(false);
  }

  if (loading) {
    return <main className="p-8">Loading recovered material...</main>;
  }

  if (error && !material) {
    return (
      <main className="max-w-2xl p-8">
        <p className="text-red-600">{error}</p>
        <Link
          href="/dashboard/buyer"
          className="mt-4 inline-block text-emerald-700 underline"
        >
          Back to marketplace
        </Link>
      </main>
    );
  }

  if (!material || !seller) return null;

  return (
    <main className="mx-auto w-full max-w-3xl p-6 md:p-10">
      <Link
        href="/dashboard/buyer"
        className="text-sm font-medium text-emerald-700 hover:underline"
      >
        ← Back to marketplace
      </Link>

      <div className="mt-6 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">
          Recovered material
        </p>

        <h1 className="mt-2 text-3xl font-bold text-gray-900">
          {material.material_name}
        </h1>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl bg-gray-50 p-4">
            <p className="text-sm text-gray-500">Polymer type</p>
            <p className="mt-1 font-semibold text-gray-900">
              {material.polymer_type}
            </p>
          </div>

          <div className="rounded-xl bg-gray-50 p-4">
            <p className="text-sm text-gray-500">Available quantity</p>
            <p className="mt-1 font-semibold text-gray-900">
              {Number(material.quantity_kg).toLocaleString("en-IN")} kg
            </p>
          </div>

          <div className="rounded-xl bg-gray-50 p-4">
            <p className="text-sm text-gray-500">Quality</p>
            <p className="mt-1 font-semibold text-gray-900">
              {material.quality || "Not specified"}
            </p>
          </div>

          <div className="rounded-xl bg-gray-50 p-4">
            <p className="text-sm text-gray-500">Location</p>
            <p className="mt-1 font-semibold text-gray-900">
              {[material.city, material.state].filter(Boolean).join(", ") ||
                "Not specified"}
            </p>
          </div>

          <div className="rounded-xl bg-gray-50 p-4 sm:col-span-2">
            <p className="text-sm text-gray-500">Recycler</p>
            <p className="mt-1 font-semibold text-gray-900">
              {seller.business_name}
            </p>
          </div>
        </div>
      </div>

      <form
        onSubmit={submitOffer}
        className="mt-6 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm"
      >
        <h2 className="text-xl font-bold text-gray-900">
          Submit purchase offer
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          Propose the quantity and price you are willing to pay.
        </p>

        <label className="mt-6 block text-sm font-medium text-gray-700">
          Required quantity (kg)
        </label>
        <input
          type="number"
          min="0.01"
          max={material.quantity_kg}
          step="0.01"
          required
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          className="mt-2 w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 outline-none focus:border-emerald-600"
        />

        <label className="mt-5 block text-sm font-medium text-gray-700">
          Your offer price (₹ per kg)
        </label>
        <input
          type="number"
          min="0"
          step="0.01"
          required
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          className="mt-2 w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 outline-none focus:border-emerald-600"
        />

        <label className="mt-5 block text-sm font-medium text-gray-700">
          Message to recycler (optional)
        </label>
        <textarea
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Add delivery requirements or other details..."
          className="mt-2 w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 outline-none focus:border-emerald-600"
        />

        <div className="mt-5 rounded-lg bg-emerald-50 p-4">
          <p className="text-sm text-emerald-800">Estimated offer value</p>
          <p className="mt-1 text-2xl font-bold text-emerald-900">
            ₹
            {(
              (Number(quantity) || 0) * (Number(price) || 0)
            ).toLocaleString("en-IN", { maximumFractionDigits: 2 })}
          </p>
        </div>

        {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
        {success && (
          <p className="mt-4 text-sm font-medium text-emerald-700">
            {success}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting || Boolean(success)}
          className="mt-6 w-full rounded-lg bg-emerald-700 px-5 py-3 font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "Submitting offer..." : "Submit purchase offer"}
        </button>
      </form>
    </main>
  );
}
