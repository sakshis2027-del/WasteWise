
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";

type Offer = {
  id: string;
  material_id: string;
  offering_business_id: string;
  quantity_kg: number;
  price_per_kg: number;
  message: string | null;
  status: string;
  created_at: string;
};

type Material = {
  id: string;
  material_name: string;
  polymer_type: string;
  listing_type: string;
};

type Business = {
  id: string;
  business_name: string;
};

type OfferCard = {
  offer: Offer;
  material: Material | undefined;
  buyer: Business | undefined;
};

export default function RecyclerOffersPage() {
  const router = useRouter();

  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [businessId, setBusinessId] = useState("");
  const [offers, setOffers] = useState<OfferCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadOffers = useCallback(async () => {
    setLoading(true);
    setError("");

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

    if (profile?.role !== "recycler") {
      router.replace("/login");
      return;
    }

    const { data: businessData, error: businessError } = await supabase
      .from("businesses")
      .select("id, business_name")
      .eq("owner_user_id", user.id)
      .eq("business_type", "recycler")
      .order("created_at", { ascending: true });

    if (businessError || !businessData?.length) {
      setError(businessError?.message || "No recycler business found.");
      setLoading(false);
      return;
    }

    const businessList = businessData as Business[];
    setBusinesses(businessList);

    const params = new URLSearchParams(window.location.search);
    const requestedId = params.get("business_id");

    const selectedBusiness =
      businessList.find((item) => item.id === requestedId) ||
      businessList[0];

    setBusinessId(selectedBusiness.id);

    const { data: materials, error: materialError } = await supabase
      .from("materials")
      .select("id, material_name, polymer_type, listing_type")
      .eq("business_id", selectedBusiness.id)
      .eq("listing_type", "recovered_material");

    if (materialError) {
      setError(materialError.message);
      setLoading(false);
      return;
    }

    const materialList = (materials || []) as Material[];

    if (!materialList.length) {
      setOffers([]);
      setLoading(false);
      return;
    }

    const materialIds = materialList.map((item) => item.id);

    const { data: offerData, error: offerError } = await supabase
      .from("offers")
      .select(
        "id, material_id, offering_business_id, quantity_kg, price_per_kg, message, status, created_at"
      )
      .in("material_id", materialIds)
      .order("created_at", { ascending: false });

    if (offerError) {
      setError(offerError.message);
      setLoading(false);
      return;
    }

    const offerList = (offerData || []) as Offer[];

    if (!offerList.length) {
      setOffers([]);
      setLoading(false);
      return;
    }

    const buyerIds = [
      ...new Set(offerList.map((offer) => offer.offering_business_id)),
    ];

    const { data: buyers, error: buyerError } = await supabase
      .from("businesses")
      .select("id, business_name")
      .in("id", buyerIds);

    if (buyerError) {
      setError(buyerError.message);
      setLoading(false);
      return;
    }

    const materialMap = new Map(
      materialList.map((material) => [material.id, material])
    );

    const buyerMap = new Map(
      (buyers || []).map((buyer) => [buyer.id, buyer as Business])
    );

    setOffers(
      offerList.map((offer) => ({
        offer,
        material: materialMap.get(offer.material_id),
        buyer: buyerMap.get(offer.offering_business_id),
      }))
    );

    setLoading(false);
  }, [router]);

  useEffect(() => {
    void loadOffers();
  }, [loadOffers]);

  function switchBusiness(nextId: string) {
    setBusinessId(nextId);
    router.push(
      `/dashboard/recycler/offers?business_id=${encodeURIComponent(nextId)}`
    );
  }

  async function acceptOffer(offerId: string) {
    if (
      !window.confirm(
        "Accept this purchase offer? A transaction will be created and the material will be reserved."
      )
    ) {
      return;
    }

    setProcessingId(offerId);
    setError("");
    setNotice("");

    const supabase = createClient();

    const { data, error: rpcError } = await supabase.rpc(
      "accept_wastewise_offer",
      { p_offer_id: offerId }
    );

    if (rpcError) {
      setError(rpcError.message);
      setProcessingId("");
      return;
    }

    setNotice(`Offer accepted successfully. Transaction created: ${data}`);
    setProcessingId("");
    await loadOffers();
  }

  async function rejectOffer(offerId: string) {
    if (
      !window.confirm("Are you sure you want to reject this purchase offer?")
    ) {
      return;
    }

    setProcessingId(offerId);
    setError("");
    setNotice("");

    const supabase = createClient();

    const { error: updateError } = await supabase
      .from("offers")
      .update({ status: "rejected" })
      .eq("id", offerId)
      .eq("status", "pending");

    if (updateError) {
      setError(updateError.message);
      setProcessingId("");
      return;
    }

    setNotice("Purchase offer rejected.");
    setProcessingId("");
    await loadOffers();
  }

  const pendingCount = offers.filter(
    (item) => item.offer.status === "pending"
  ).length;

  const acceptedCount = offers.filter(
    (item) => item.offer.status === "accepted"
  ).length;

  if (loading) {
    return <main className="p-8">Loading incoming offers...</main>;
  }

  return (
    <main className="min-h-screen bg-gray-50 p-6 md:p-10">
      <div className="mx-auto max-w-6xl">
        <Link
          href={`/dashboard/recycler?business_id=${encodeURIComponent(businessId)}`}
          className="text-sm font-medium text-emerald-700 hover:underline"
        >
          ← Back to Recycler Dashboard
        </Link>

        <div className="mt-6">
          <h1 className="text-3xl font-bold text-gray-900">
            Incoming Purchase Offers
          </h1>
          <p className="mt-2 text-gray-500">
            Review purchase offers received by your selected business.
          </p>
        </div>

        {businesses.length > 0 && (
          <div className="mt-6 rounded-xl border bg-white p-4">
            <label className="mb-2 block text-sm font-semibold text-gray-700">
              Select business / location
            </label>
            <select
              value={businessId}
              onChange={(event) => switchBusiness(event.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white p-3 sm:max-w-md"
            >
              {businesses.map((business) => (
                <option key={business.id} value={business.id}>
                  {business.business_name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Total Offers</p>
            <p className="mt-2 text-3xl font-bold text-gray-900">
              {offers.length}
            </p>
          </div>

          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Pending Offers</p>
            <p className="mt-2 text-3xl font-bold text-amber-600">
              {pendingCount}
            </p>
          </div>

          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Accepted Offers</p>
            <p className="mt-2 text-3xl font-bold text-emerald-700">
              {acceptedCount}
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-6 rounded-lg bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {notice && (
          <div className="mt-6 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-800">
            {notice}
          </div>
        )}

        {offers.length === 0 ? (
          <div className="mt-7 rounded-xl border border-gray-200 bg-white p-10 text-center">
            <h2 className="text-xl font-bold text-gray-800">
              No purchase offers yet
            </h2>
            <p className="mt-2 text-gray-500">
              Offers received against this business&apos;s recovered-material
              listings will appear here.
            </p>
          </div>
        ) : (
          <div className="mt-7 space-y-5">
            {offers.map(({ offer, material, buyer }) => (
              <div
                key={offer.id}
                className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold text-gray-900">
                      {material?.material_name || "Recovered material"}
                    </h2>
                    <p className="mt-1 text-sm text-gray-500">
                      {material?.polymer_type || "Polymer not specified"}
                    </p>
                  </div>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      offer.status === "pending"
                        ? "bg-amber-100 text-amber-800"
                        : offer.status === "accepted"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-red-100 text-red-800"
                    }`}
                  >
                    {offer.status.toUpperCase()}
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <p className="text-sm text-gray-500">Buyer</p>
                    <p className="mt-1 font-semibold text-gray-900">
                      {buyer?.business_name || "Buyer business"}
                    </p>
                  </div>

                  <div>
                    <p className="text-sm text-gray-500">Quantity</p>
                    <p className="mt-1 font-semibold text-gray-900">
                      {Number(offer.quantity_kg).toLocaleString("en-IN")} kg
                    </p>
                  </div>

                  <div>
                    <p className="text-sm text-gray-500">Offered price</p>
                    <p className="mt-1 font-semibold text-gray-900">
                      ₹{Number(offer.price_per_kg).toLocaleString("en-IN")}/kg
                    </p>
                  </div>

                  <div>
                    <p className="text-sm text-gray-500">Total offer value</p>
                    <p className="mt-1 font-bold text-emerald-700">
                      ₹
                      {(
                        Number(offer.quantity_kg) *
                        Number(offer.price_per_kg)
                      ).toLocaleString("en-IN")}
                    </p>
                  </div>
                </div>

                {offer.message && (
                  <div className="mt-5 rounded-lg bg-gray-50 p-4">
                    <p className="text-xs font-semibold uppercase text-gray-500">
                      Buyer&apos;s message
                    </p>
                    <p className="mt-2 text-sm text-gray-700">
                      {offer.message}
                    </p>
                  </div>
                )}

                <p className="mt-4 text-xs text-gray-400">
                  Submitted:{" "}
                  {new Date(offer.created_at).toLocaleString("en-IN")}
                </p>

                {offer.status === "pending" && (
                  <div className="mt-5 flex flex-wrap gap-3">
                    <button
                      onClick={() => void acceptOffer(offer.id)}
                      disabled={processingId === offer.id}
                      className="rounded-lg bg-emerald-700 px-5 py-2.5 font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      {processingId === offer.id
                        ? "Processing..."
                        : "Accept Offer"}
                    </button>

                    <button
                      onClick={() => void rejectOffer(offer.id)}
                      disabled={processingId === offer.id}
                      className="rounded-lg border border-red-300 px-5 py-2.5 font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      Reject Offer
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
