
import { Suspense } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase-server";
import { hasFeature } from "@/lib/subscription";
import LogisticsPlanner from "@/components/LogisticsPlanner";

type UserRole = "generator" | "recycler" | "buyer";

export default function LogisticsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-gray-600">
          Loading Logistics & Route Planner...
        </div>
      }
    >
      <LogisticsContent />
    </Suspense>
  );
}

async function LogisticsContent() {
  await io();

  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profileError || !profile?.role) {
    redirect("/dashboard");
  }

  const role = profile.role.toLowerCase();

  const allowedRoles: UserRole[] = [
    "generator",
    "recycler",
    "buyer",
  ];

  if (!allowedRoles.includes(role as UserRole)) {
    redirect("/dashboard");
  }

  const advancedLogisticsEnabled = await hasFeature(
    "advanced_logistics"
  );

  return (
    <LogisticsPlanner
      userRole={role as UserRole}
      advancedLogisticsEnabled={advancedLogisticsEnabled}
    />
  );
}
