
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase-server";
import { getActiveBusiness } from "@/lib/active-business";
import ActiveLocationSwitcher from "@/components/ActiveLocationSwitcher";

export const instant = false;

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .single();

  const role = profile?.role || "generator";

  const roleNames: Record<string, string> = {
    generator: "Waste Generator",
    recycler: "Recycler",
    buyer: "Recovered Material Buyer",
  };

  const { data: businesses } = await supabase
    .from("businesses")
    .select("id, business_name, business_type, city, state, created_at")
    .eq("owner_user_id", user.id)
    .order("created_at", { ascending: true });

  const activeBusiness = await getActiveBusiness(user.id);

  let activePlan = "free";
  let hasMultiLocation = false;

  const primaryBusiness = businesses?.[0];

  if (primaryBusiness) {
    const { data: subscription } = await supabase
      .from("business_subscriptions")
      .select("plan_id, status, starts_at, ends_at")
      .eq("business_id", primaryBusiness.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const now = new Date();

    if (
      subscription &&
      ["active", "trialing"].includes(subscription.status) &&
      (!subscription.starts_at ||
        new Date(subscription.starts_at) <= now) &&
      (!subscription.ends_at ||
        new Date(subscription.ends_at) > now)
    ) {
      activePlan = subscription.plan_id;

      const { data: feature } = await supabase
        .from("plan_features")
        .select("is_enabled")
        .eq("plan_id", subscription.plan_id)
        .eq("feature_key", "multi_location")
        .maybeSingle();

      hasMultiLocation = feature?.is_enabled === true;
    }
  }

  const planNames: Record<string, string> = {
    free: "Free",
    professional: "Professional",
    enterprise: "Enterprise",
  };

  const planName = planNames[activePlan] || "Free";

  const dashboardLinks = [
    {
      label: "Generator",
      href: "/dashboard/generator",
      role: "generator",
      icon: "♻️",
    },
    {
      label: "Recycler",
      href: "/dashboard/recycler",
      role: "recycler",
      icon: "🔄",
    },
    {
      label: "Buyer",
      href: "/dashboard/buyer",
      role: "buyer",
      icon: "🛒",
    },
  ];

  return (
    <div className="min-h-screen bg-gray-50 md:flex">
      <aside className="w-full border-b border-gray-200 bg-white md:min-h-screen md:w-64 md:border-b-0 md:border-r">
        <div className="border-b border-gray-200 p-6">
          <Link
            href="/dashboard"
            className="text-2xl font-extrabold text-emerald-800"
          >
            WasteWise
          </Link>
          <p className="mt-1 text-xs text-gray-500">
            Industrial Circular Material Intelligence
          </p>
        </div>

        <div className="p-5">
          <p className="mb-3 text-xs font-bold uppercase tracking-wider text-gray-400">
            Workspace
          </p>

          <nav className="space-y-2">
            {dashboardLinks.map((item) => (
              <div key={item.role}>
                {role === item.role ? (
                  <Link
                    href={item.href}
                    className="flex items-center gap-3 rounded-lg bg-emerald-50 px-4 py-3 font-semibold text-emerald-800"
                  >
                    <span>{item.icon}</span>
                    {item.label}
                  </Link>
                ) : (
                  <div className="flex items-center justify-between rounded-lg px-4 py-3 text-sm text-gray-400">
                    <span>
                      {item.icon} {item.label}
                    </span>
                    <span className="text-xs">Switch account</span>
                  </div>
                )}
              </div>
            ))}
          </nav>

          <p className="mb-3 mt-8 text-xs font-bold uppercase tracking-wider text-gray-400">
            Operations
          </p>

          <nav className="space-y-2">
            <Link href="/dashboard/logistics" className="block rounded-lg px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-100">
              🚚 Logistics & Route Planner
            </Link>
            <Link href="/dashboard/transactions" className="block rounded-lg px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-100">
              ↔️ Transactions
            </Link>
            <Link href="/dashboard/analytics" className="block rounded-lg px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-100">
              📊 Analytics
            </Link>
            <Link href="/dashboard/ai-insights" className="block rounded-lg px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-100">
              ✨ AI Insights
            </Link>
            <Link href="/dashboard/locations" className="block rounded-lg px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-100">
              🏢 Multi-location Management
            </Link>
            <Link href="/dashboard/workflows" className="block rounded-lg px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-100">
              ⚙️ Workflow Automation
            </Link>
            <Link href="/dashboard/notifications" className="block rounded-lg px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-100">
              🔔 Notifications
            </Link>

            {role === "generator" && (
              <Link href="/dashboard/generator/offers" className="block rounded-lg px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-100">
                📩 Incoming Offers
              </Link>
            )}

            {role === "recycler" && (
              <>
                <Link href="/dashboard/recycler/capabilities" className="block rounded-lg px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-100">
                  ⚙️ Processing Capabilities
                </Link>
                <Link href="/dashboard/recycler/offers" className="block rounded-lg px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-100">
                  📩 Incoming Offers
                </Link>
              </>
            )}

            {role === "buyer" && (
              <Link href="/dashboard/buyer" className="block rounded-lg px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-100">
                🛒 Marketplace
              </Link>
            )}

            <Link href="/onboarding/business" className="block rounded-lg px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-100">
              🏢 Business Profile
            </Link>
            <Link href="/dashboard/plans" className="block rounded-lg px-4 py-3 text-sm font-semibold text-emerald-800 hover:bg-emerald-50">
              💎 Subscription Plans
            </Link>
          </nav>
        </div>

        <div className="border-t border-gray-200 p-5 md:mt-8">
          <p className="truncate text-sm font-semibold text-gray-800">
            {profile?.full_name || user.email}
          </p>
          <p className="mt-1 text-xs text-emerald-700">
            {roleNames[role] || role}
          </p>

          <div className="mt-3 rounded-lg bg-emerald-50 p-3">
            <p className="text-xs text-gray-500">Current subscription</p>
            <p className="mt-1 font-bold text-emerald-800">
              {planName} Plan
            </p>
          </div>

          <div className="mt-4 flex gap-3 text-sm">
            <Link href="/logout" className="font-semibold text-red-600 hover:underline">
              Logout
            </Link>
            <Link href="/login" className="font-semibold text-gray-600 hover:underline">
              Switch Account
            </Link>
          </div>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 bg-white px-6 py-4">
          <p className="text-sm font-medium text-gray-600">
            {roleNames[role] || role} Workspace
          </p>

          <div className="flex flex-wrap items-center gap-4">
            <ActiveLocationSwitcher
              businesses={businesses || []}
              activeBusinessId={activeBusiness?.id || ""}
              hasMultiLocation={hasMultiLocation}
            />

            <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold text-emerald-800">
              {planName} Plan
            </span>
          </div>
        </header>

        <div className="p-5 md:p-8">{children}</div>
      </div>
    </div>
  );
}
