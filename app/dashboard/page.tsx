
import Link from "next/link";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase-server";

export const instant = false;

export default async function DashboardHomePage() {
  await connection();

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user?.id)
    .maybeSingle();

  const role = profile?.role || "generator";

  const rolePages: Record<
    string,
    { title: string; href: string; description: string }
  > = {
    generator: {
      title: "Waste Generator Workspace",
      href: "/dashboard/generator",
      description: "Manage waste listings and incoming offers.",
    },
    recycler: {
      title: "Recycler Workspace",
      href: "/dashboard/recycler",
      description: "Manage processing capabilities and material offers.",
    },
    buyer: {
      title: "Buyer Workspace",
      href: "/dashboard/buyer",
      description: "Explore recovered materials and manage purchases.",
    },
  };

  const workspace = rolePages[role] || rolePages.generator;

  const dashboardCards = [
    {
      title: "My Workspace",
      description: workspace.description,
      href: workspace.href,
      icon: "🏭",
    },
    {
      title: "Analytics",
      description: "View transaction and business performance.",
      href: "/dashboard/analytics",
      icon: "📊",
    },
    {
      title: "Multi-location Management",
      description:
        "Manage multiple business locations and switch your active location.",
      href: "/dashboard/locations",
      icon: "🏢",
    },
    {
      title: "Workflow Automation",
      description:
        "Configure automated notifications for offers and successful payments.",
      href: "/dashboard/workflows",
      icon: "⚙️",
    },
    {
      title: "Transactions",
      description: "Track your business transactions.",
      href: "/dashboard/transactions",
      icon: "↔️",
    },
    {
      title: "Logistics",
      description: "Manage logistics, weather alerts and route planning.",
      href: "/dashboard/logistics",
      icon: "🚚",
    },
    {
      title: "Business Profile",
      description: "View your registered business details.",
      href: "/onboarding/business",
      icon: "🏢",
    },
    {
      title: "Subscription Plans",
      description: "View available subscription plans and features.",
      href: "/dashboard/plans",
      icon: "💎",
    },
    {
      title: "Notifications",
      description: "View your latest notifications.",
      href: "/dashboard/notifications",
      icon: "🔔",
    },
  ];

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">
          Welcome, {profile?.full_name || "User"}!
        </h1>

        <p className="mt-2 text-gray-600">
          Welcome to your WasteWise dashboard. Manage your circular material
          operations from one place.
        </p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {dashboardCards.map((card) => (
          <Link
            key={card.title}
            href={card.href}
            className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm transition hover:border-emerald-400 hover:shadow-md"
          >
            <div className="text-3xl">{card.icon}</div>

            <h2 className="mt-4 text-lg font-bold text-gray-900">
              {card.title}
            </h2>

            <p className="mt-2 text-sm text-gray-600">
              {card.description}
            </p>

            <p className="mt-4 text-sm font-semibold text-emerald-700">
              Open →
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
