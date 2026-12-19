
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";

const POLYMERS = ["HDPE", "LDPE", "PET", "PP", "PVC", "PS", "Other"];

const METHODS = [
  "Sorting",
  "Washing",
  "Shredding",
  "Grinding",
  "Pelletisation",
  "Extrusion",
  "Injection Moulding",
];

type Business = {
  id: string;
  business_name: string;
  city: string | null;
  state: string | null;
};

export default function RecyclerCapabilitiesPage() {
  const router = useRouter();

  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [businessId, setBusinessId] = useState("");
  const [polymers, setPolymers] = useState<string[]>([]);
  const [methods, setMethods] = useState<string[]>([]);
  const [capacity, setCapacity] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadCapabilities() {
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
        .select("id, business_name, city, state")
        .eq("owner_user_id", user.id)
        .eq("business_type", "recycler")
        .order("created_at", { ascending: true });

      if (businessError) {
        setError(businessError.message);
        setLoading(false);
        return;
      }

      if (!businessData || businessData.length === 0) {
        setError("No recycler business found. Please complete onboarding.");
        setLoading(false);
        return;
      }

      const availableBusinesses = businessData as Business[];
      setBusinesses(availableBusinesses);

      // Read selected business from the URL.
      const requestedBusinessId = new URLSearchParams(
        window.location.search
      ).get("business_id");

      // Only allow a business owned by the logged-in user.
      const selectedBusiness =
        availableBusinesses.find(
          (business) => business.id === requestedBusinessId
        ) || availableBusinesses[0];

      setBusinessId(selectedBusiness.id);

      const { data: existing, error: capabilityError } = await supabase
        .from("recycler_capabilities")
        .select("*")
        .eq("business_id", selectedBusiness.id)
        .maybeSingle();

      if (capabilityError) {
        setError(capabilityError.message);
        setLoading(false);
        return;
      }

      if (existing) {
        setPolymers(existing.supported_polymers || []);
        setMethods(existing.processing_methods || []);
        setCapacity(String(existing.monthly_capacity_kg ?? ""));
      } else {
        setPolymers([]);
        setMethods([]);
        setCapacity("");
      }

      setLoading(false);
    }

    loadCapabilities();
  }, [router]);

  function handleBusinessChange(newBusinessId: string) {
    if (!newBusinessId || newBusinessId === businessId) return;

    window.location.href = `/dashboard/recycler/capabilities?business_id=${encodeURIComponent(
      newBusinessId
    )}`;
  }

  function toggleValue(
    value: string,
    current: string[],
    setter: (values: string[]) => void
  ) {
    setter(
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value]
    );
  }

  async function saveCapabilities(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setError("");
    setMessage("");

    if (!businessId) {
      setError("Please select a recycler business.");
      return;
    }

    const capacityValue = Number(capacity);

    if (!Number.isFinite(capacityValue) || capacityValue <= 0) {
      setError("Enter a valid monthly processing capacity.");
      return;
    }

    if (polymers.length === 0) {
      setError("Select at least one supported polymer.");
      return;
    }

    if (methods.length === 0) {
      setError("Select at least one processing method.");
      return;
    }

    setSaving(true);

    const supabase = createClient();

    // Verify ownership again before saving.
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      router.replace("/login");
      return;
    }

    const { data: ownedBusiness, error: ownershipError } = await supabase
      .from("businesses")
      .select("id")
      .eq("id", businessId)
      .eq("owner_user_id", user.id)
      .eq("business_type", "recycler")
      .maybeSingle();

    if (ownershipError || !ownedBusiness) {
      setError("You are not authorised to update this business.");
      setSaving(false);
      return;
    }

    const { error: saveError } = await supabase
      .from("recycler_capabilities")
      .upsert(
        {
          business_id: businessId,
          supported_polymers: polymers,
          monthly_capacity_kg: capacityValue,
          processing_methods: methods,
        },
        { onConflict: "business_id" }
      );

    if (saveError) {
      setError(saveError.message);
      setSaving(false);
      return;
    }

    setMessage(
      `Capabilities saved successfully for ${
        businesses.find((item) => item.id === businessId)?.business_name ||
        "this business"
      }.`
    );

    setSaving(false);
  }

  if (loading) {
    return <main className="p-8">Loading recycler capabilities...</main>;
  }

  return (
    <main className="min-h-screen bg-gray-50 p-6 md:p-10">
      <div className="mx-auto max-w-3xl">
        <button
          type="button"
          onClick={() =>
            router.push(
              `/dashboard/recycler?business_id=${encodeURIComponent(
                businessId
              )}`
            )
          }
          className="text-sm font-medium text-emerald-700 hover:underline"
        >
          ← Back to Recycler Dashboard
        </button>

        <div className="mt-6 rounded-2xl border border-gray-200 bg-white p-7 shadow-sm">
          <h1 className="text-3xl font-bold text-gray-900">
            Recycler Capabilities
          </h1>

          <p className="mt-2 text-gray-500">
            Configure the processing capabilities of each of your recycler
            businesses separately.
          </p>

          {businesses.length > 0 && (
            <section className="mt-6 rounded-xl bg-gray-50 p-5">
              <label
                htmlFor="business-selector"
                className="block text-sm font-semibold text-gray-800"
              >
                Select Business / Location
              </label>

              <select
                id="business-selector"
                value={businessId}
                onChange={(e) => handleBusinessChange(e.target.value)}
                className="mt-2 w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900"
              >
                {businesses.map((business) => (
                  <option key={business.id} value={business.id}>
                    {business.business_name}
                    {business.city ? ` — ${business.city}` : ""}
                  </option>
                ))}
              </select>

              <p className="mt-2 text-xs text-gray-500">
                Your changes will be saved only for the selected business.
              </p>
            </section>
          )}

          {error && (
            <div className="mt-5 rounded-lg bg-red-50 p-4 text-sm text-red-700">
              {error}
            </div>
          )}

          {message && (
            <div className="mt-5 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-800">
              {message}
            </div>
          )}

          <form onSubmit={saveCapabilities} className="mt-7 space-y-7">
            <section>
              <h2 className="font-bold text-gray-900">
                1. Supported Polymer Types
              </h2>

              <p className="mt-1 text-sm text-gray-500">
                Select the plastic polymers this facility can process.
              </p>

              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {POLYMERS.map((polymer) => (
                  <label
                    key={polymer}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 p-3 hover:bg-emerald-50"
                  >
                    <input
                      type="checkbox"
                      checked={polymers.includes(polymer)}
                      onChange={() =>
                        toggleValue(polymer, polymers, setPolymers)
                      }
                      className="accent-emerald-700"
                    />
                    <span className="text-sm font-medium text-gray-800">
                      {polymer}
                    </span>
                  </label>
                ))}
              </div>
            </section>

            <section>
              <h2 className="font-bold text-gray-900">
                2. Monthly Processing Capacity
              </h2>

              <p className="mt-1 text-sm text-gray-500">
                Enter this facility's approximate monthly capacity in
                kilograms.
              </p>

              <input
                type="number"
                min="1"
                step="1"
                required
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                placeholder="Example: 10000"
                className="mt-4 w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 outline-none focus:border-emerald-600"
              />

              <p className="mt-2 text-xs text-gray-400">
                Enter the capacity this facility can realistically process
                per month.
              </p>
            </section>

            <section>
              <h2 className="font-bold text-gray-900">
                3. Processing Methods
              </h2>

              <p className="mt-1 text-sm text-gray-500">
                Select the processing operations available at this facility.
              </p>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {METHODS.map((method) => (
                  <label
                    key={method}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 p-3 hover:bg-emerald-50"
                  >
                    <input
                      type="checkbox"
                      checked={methods.includes(method)}
                      onChange={() =>
                        toggleValue(method, methods, setMethods)
                      }
                      className="accent-emerald-700"
                    />
                    <span className="text-sm font-medium text-gray-800">
                      {method}
                    </span>
                  </label>
                ))}
              </div>
            </section>

            <button
              type="submit"
              disabled={saving || !businessId}
              className="w-full rounded-lg bg-emerald-700 px-5 py-3 font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {saving ? "Saving capabilities..." : "Save Capabilities"}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
