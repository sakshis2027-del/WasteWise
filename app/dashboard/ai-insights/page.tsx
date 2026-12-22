
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase-server";
import { getActiveBusiness } from "@/lib/active-business";
import AIInsightsClient from "./AIInsightsClient";

function AIInsightsLoading() {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-6">
      <p className="text-sm text-gray-600">
        Loading your AI Insights...
      </p>
    </div>
  );
}

export default function AIInsightsPage() {
  return (
    <Suspense fallback={<AIInsightsLoading />}>
      <AIInsightsContent />
    </Suspense>
  );
}

async function AIInsightsContent() {
  await connection();

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: businesses, error } = await supabase
    .from("businesses")
    .select("id, business_name, business_type")
    .eq("owner_user_id", user.id)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("AI Insights business fetch error:", error.message);

    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6">
        <h2 className="text-lg font-semibold text-red-700">
          Unable to load your businesses
        </h2>
        <p className="mt-2 text-sm text-red-600">
          Please refresh the page and try again.
        </p>
      </div>
    );
  }

  const activeBusiness = await getActiveBusiness(user.id);

  return (
    <AIInsightsClient
      businesses={businesses || []}
      activeBusinessId={activeBusiness?.id || ""}
    />
  );
}
