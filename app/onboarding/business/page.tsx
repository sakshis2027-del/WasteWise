
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";

type Business = {
  id: string;
  business_name: string;
  business_type: string;
  gst_number: string | null;
  city: string;
  state: string;
  created_at: string;
};

export default function BusinessOnboarding() {
  const router = useRouter();
  const supabase = createClient();

  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [businessName, setBusinessName] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [role, setRole] = useState("");

  useEffect(() => {
    async function loadBusiness() {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        setMessage("Please log in to view your business profile.");
        setLoading(false);
        return;
      }

      const [businessResult, profileResult] = await Promise.all([
        supabase
          .from("businesses")
          .select(
            "id, business_name, business_type, gst_number, city, state, created_at"
          )
          .eq("owner_user_id", user.id)
          .order("created_at", { ascending: false }),

        supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .maybeSingle(),
      ]);

      if (businessResult.error) {
        setMessage(businessResult.error.message);
        setLoading(false);
        return;
      }

      if (profileResult.error) {
        setMessage(profileResult.error.message);
        setLoading(false);
        return;
      }

      setBusinesses(businessResult.data || []);
      setRole(profileResult.data?.role || "");
      setLoading(false);
    }

    loadBusiness();
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setMessage("");

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      setMessage("Please log in before registering your business.");
      setSaving(false);
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profileError || !profile) {
      setMessage("Could not verify your account role.");
      setSaving(false);
      return;
    }

    const { data: existing, error: lookupError } = await supabase
      .from("businesses")
      .select("id")
      .eq("owner_user_id", user.id)
      .limit(1);

    if (lookupError) {
      setMessage(lookupError.message);
      setSaving(false);
      return;
    }

    if (existing && existing.length > 0) {
      setMessage("Your business is already registered. Refreshing profile...");
      setSaving(false);
      router.refresh();
      window.location.reload();
      return;
    }

    const { error } = await supabase.from("businesses").insert({
      owner_user_id: user.id,
      business_name: businessName.trim(),
      business_type: profile.role,
      city: city.trim(),
      state: state.trim(),
    });

    if (error) {
      setMessage(error.message);
      setSaving(false);
      return;
    }

    router.refresh();
    window.location.reload();
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[#071b17] flex items-center justify-center">
        <p className="text-emerald-400">Loading your business profile...</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#071b17] flex items-center justify-center p-6">
      <div className="w-full max-w-2xl rounded-2xl border border-white/10 bg-[#102923] p-8">

        <p className="text-sm font-semibold tracking-widest text-emerald-400">
          WASTEWISE
        </p>

        {businesses.length > 0 ? (
          <>
            <h1 className="mt-5 text-3xl font-bold text-white">
              Your Business Profile
            </h1>

            <p className="mt-2 text-sm text-gray-400">
              View your registered business details.
            </p>

            <div className="mt-8 space-y-5">
              {businesses.map((business) => (
                <div
                  key={business.id}
                  className="rounded-xl border border-white/10 bg-[#071b17] p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-xl font-semibold text-white">
                      {business.business_name}
                    </h2>

                    <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold capitalize text-emerald-400">
                      {business.business_type}
                    </span>
                  </div>

                  <div className="mt-6 grid gap-5 sm:grid-cols-2">
                    <div>
                      <p className="text-xs text-gray-500">City</p>
                      <p className="mt-1 text-white">{business.city}</p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">State</p>
                      <p className="mt-1 text-white">{business.state}</p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">GST Number</p>
                      <p className="mt-1 text-white">
                        {business.gst_number || "Not provided"}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">Registration date</p>
                      <p className="mt-1 text-white">
                        {new Date(business.created_at).toLocaleDateString("en-IN")}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <button
              onClick={() => router.push("/dashboard")}
              className="mt-7 w-full rounded-lg bg-emerald-500 p-3 font-semibold text-[#071b17] hover:bg-emerald-400"
            >
              Back to Dashboard
            </button>
          </>
        ) : (
          <>
            <h1 className="mt-5 text-3xl font-bold text-white">
              Register your business
            </h1>

            <p className="mt-2 text-sm text-gray-400">
              Tell us about your company to get started on WasteWise.
            </p>

            <form onSubmit={handleSubmit} className="mt-8 space-y-5">
              <div>
                <label className="mb-2 block text-sm text-gray-300">
                  Business name
                </label>
                <input
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Enter your company name"
                  className="w-full rounded-lg border border-white/10 bg-[#071b17] p-3 text-white outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-300">
                  City
                </label>
                <input
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Enter your city"
                  className="w-full rounded-lg border border-white/10 bg-[#071b17] p-3 text-white outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-300">
                  State
                </label>
                <input
                  required
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  placeholder="Enter your state"
                  className="w-full rounded-lg border border-white/10 bg-[#071b17] p-3 text-white outline-none focus:border-emerald-500"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-lg bg-emerald-500 p-3 font-semibold text-[#071b17] hover:bg-emerald-400 disabled:opacity-50"
              >
                {saving ? "Registering..." : "Register business"}
              </button>
            </form>
          </>
        )}

        {message && (
          <p className="mt-5 text-sm text-red-300">{message}</p>
        )}
      </div>
    </main>
  );
}
