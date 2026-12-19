
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase-server";
import { getActiveBusiness } from "@/lib/active-business";

export const instant = false;

type Props = {
  searchParams: Promise<{ business_id?: string }>;
};

export default async function RecyclerDashboard({ searchParams }: Props) {
  await connection();

  const { business_id } = await searchParams;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name")
    .eq("id", user.id)
    .single();

  if (profile?.role !== "recycler") redirect("/login");

  const { data: businesses, error: businessesError } = await supabase
    .from("businesses")
    .select("id, business_name, business_type, city, state, created_at")
    .eq("owner_user_id", user.id)
    .eq("business_type", "recycler")
    .order("created_at", { ascending: true });

  if (businessesError) throw new Error(businessesError.message);

  if (!businesses?.length) redirect("/onboarding/business");

  const activeBusiness = await getActiveBusiness(user.id);

  const business =
    businesses.find((item) => item.id === business_id) ||
    businesses.find((item) => item.id === activeBusiness?.id) ||
    businesses[0];

  const businessQuery = `?business_id=${encodeURIComponent(business.id)}`;

  const { data: capabilities } = await supabase
    .from("recycler_capabilities")
    .select("*")
    .eq("business_id", business.id)
    .maybeSingle();

  const { data: materials } = await supabase
    .from("materials")
    .select("*")
    .eq("listing_type", "waste")
    .eq("status", "active")
    .order("created_at", { ascending: false });

  // Fetch offers submitted by the currently selected recycler business.
  const { data: submittedOffers, error: offersError } = await supabase
    .from("offers")
    .select(
      "id, material_id, quantity_kg, price_per_kg, status, created_at"
    )
    .eq("submitted_by", user.id)
    .eq("offering_business_id", business.id)
    .order("created_at", { ascending: false });

  if (offersError) {
    console.error("Submitted offers error:", offersError.message);
  }

  const availableMaterials = materials || [];
  const offers = submittedOffers || [];
  const supportedPolymers = capabilities?.supported_polymers || [];
  const monthlyCapacity = Number(capabilities?.monthly_capacity_kg || 0);

  // Retrieve material details associated with submitted offers.
  const offeredMaterialIds = [
    ...new Set(offers.map((offer) => offer.material_id)),
  ];

  const { data: offeredMaterials } =
    offeredMaterialIds.length > 0
      ? await supabase
          .from("materials")
          .select("id, material_name, polymer_type, city, business_id")
          .in("id", offeredMaterialIds)
      : { data: [] };

  const offeredMaterialMap = new Map(
    (offeredMaterials || []).map((item) => [item.id, item])
  );

  // Retrieve generator business details for marketplace listings and submitted offers.
  const materialBusinessIds = [
    ...new Set([
      ...availableMaterials.map((item) => item.business_id),
      ...(offeredMaterials || []).map((item) => item.business_id),
    ]),
  ];

  const { data: generatorBusinesses } =
    materialBusinessIds.length > 0
      ? await supabase
          .from("businesses")
          .select("id, business_name, city, state")
          .in("id", materialBusinessIds)
      : { data: [] };

  const businessMap = new Map(
    (generatorBusinesses || []).map((item) => [item.id, item])
  );

  const pendingOffers = offers.filter(
    (offer) => offer.status === "pending"
  ).length;

  const acceptedOffers = offers.filter(
    (offer) => offer.status === "accepted"
  ).length;

  const rejectedOffers = offers.filter(
    (offer) => offer.status === "rejected"
  ).length;

  const matches = availableMaterials
    .map((material) => {
      const generator = businessMap.get(material.business_id);

      const polymerMatch = supportedPolymers.some(
        (polymer: string) =>
          polymer.toLowerCase() === material.polymer_type?.toLowerCase()
      );

      const capacityMatch =
        monthlyCapacity > 0 &&
        Number(material.quantity_kg) <= monthlyCapacity;

      const locationMatch =
        !!business.city &&
        !!generator?.city &&
        business.city.toLowerCase() === generator.city.toLowerCase();

      const score =
        (polymerMatch ? 50 : 0) +
        (capacityMatch ? 30 : 0) +
        (locationMatch ? 20 : 0);

      return {
        ...material,
        generator,
        polymerMatch,
        capacityMatch,
        locationMatch,
        score,
      };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  const totalAvailableQuantity = availableMaterials.reduce(
    (sum, item) => sum + Number(item.quantity_kg || 0),
    0
  );

  return (
    <main className="space-y-8">
      <section className="rounded-2xl border border-gray-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-gray-900">
              Select Business / Location
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Choose which recycler business you want to manage.
            </p>
          </div>

          <form method="GET" className="flex flex-wrap gap-2">
            <select
              name="business_id"
              defaultValue={business.id}
              className="min-w-[220px] rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm text-gray-900"
            >
              {businesses.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.business_name}
                  {item.city ? ` — ${item.city}` : ""}
                </option>
              ))}
            </select>

            <button
              type="submit"
              className="rounded-lg bg-emerald-700 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              Switch
            </button>
          </form>
        </div>

        <p className="mt-3 text-xs text-gray-500">
          {businesses.length} recycler business
          {businesses.length === 1 ? "" : "es"} registered.
        </p>
      </section>

      <section className="rounded-2xl bg-gradient-to-r from-emerald-900 to-green-700 p-7 text-white">
        <p className="text-sm text-emerald-100">Recycler Workspace</p>
        <h1 className="mt-2 text-3xl font-bold">
          Welcome, {business.business_name}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-emerald-100">
          Discover industrial plastic waste, configure your processing
          capabilities, and connect with waste generators through WasteWise.
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href={`/dashboard/recycler/capabilities${businessQuery}`}
            className="rounded-lg bg-white px-5 py-3 text-sm font-semibold text-emerald-900 hover:bg-emerald-50"
          >
            Configure Capabilities
          </Link>

          <Link
            href={`/dashboard/recycler/recovered-materials/new${businessQuery}`}
            className="rounded-lg border border-white/40 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10"
          >
            List Recovered Material
          </Link>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">Available Waste Listings</p>
          <p className="mt-2 text-3xl font-bold text-gray-900">
            {availableMaterials.length}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">Available Waste Quantity</p>
          <p className="mt-2 text-3xl font-bold text-gray-900">
            {totalAvailableQuantity.toLocaleString("en-IN")} kg
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">Your Submitted Offers</p>
          <p className="mt-2 text-3xl font-bold text-gray-900">
            {offers.length}
          </p>
          <p className="mt-1 text-xs text-gray-500">
            {pendingOffers} pending · {acceptedOffers} accepted
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">Monthly Capacity</p>
          <p className="mt-2 text-3xl font-bold text-gray-900">
            {monthlyCapacity.toLocaleString("en-IN")} kg
          </p>
        </div>
      </section>

      {/* My Submitted Offers */}
      <section className="rounded-2xl border border-gray-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-gray-900">
              My Submitted Offers
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Track offers submitted by {business.business_name} to generators.
            </p>
          </div>

          <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold text-emerald-800">
            {offers.length} offers
          </span>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg bg-amber-50 p-4">
            <p className="text-sm text-amber-800">Pending</p>
            <p className="mt-1 text-2xl font-bold text-amber-900">
              {pendingOffers}
            </p>
          </div>
          <div className="rounded-lg bg-green-50 p-4">
            <p className="text-sm text-green-800">Accepted</p>
            <p className="mt-1 text-2xl font-bold text-green-900">
              {acceptedOffers}
            </p>
          </div>
          <div className="rounded-lg bg-red-50 p-4">
            <p className="text-sm text-red-800">Rejected</p>
            <p className="mt-1 text-2xl font-bold text-red-900">
              {rejectedOffers}
            </p>
          </div>
        </div>

        {offers.length === 0 ? (
          <p className="mt-5 rounded-xl bg-gray-50 p-5 text-sm text-gray-600">
            This business has not submitted any offers yet.
          </p>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="border-b bg-gray-50 text-gray-600">
                <tr>
                  <th className="p-3">Material</th>
                  <th className="p-3">Generator</th>
                  <th className="p-3">Quantity Offered</th>
                  <th className="p-3">Price per kg</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Submitted On</th>
                </tr>
              </thead>
              <tbody>
                {offers.map((offer) => {
                  const material = offeredMaterialMap.get(offer.material_id);
                  const generator = material
                    ? businessMap.get(material.business_id)
                    : null;

                  return (
                    <tr key={offer.id} className="border-b last:border-0">
                      <td className="p-3 font-medium text-gray-900">
                        {material?.material_name || "Material"}
                        {material?.polymer_type && (
                          <p className="text-xs font-normal text-gray-500">
                            {material.polymer_type}
                          </p>
                        )}
                      </td>
                      <td className="p-3">
                        {generator?.business_name || "Generator"}
                        {generator?.city && (
                          <p className="text-xs text-gray-500">
                            {generator.city}
                          </p>
                        )}
                      </td>
                      <td className="p-3">
                        {Number(offer.quantity_kg).toLocaleString("en-IN")} kg
                      </td>
                      <td className="p-3">
                        ₹{Number(offer.price_per_kg).toLocaleString("en-IN")}
                      </td>
                      <td className="p-3">
                        <span
                          className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${
                            offer.status === "accepted"
                              ? "bg-green-100 text-green-800"
                              : offer.status === "rejected"
                                ? "bg-red-100 text-red-800"
                                : offer.status === "pending"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-gray-100 text-gray-700"
                          }`}
                        >
                          {offer.status}
                        </span>
                      </td>
                      <td className="p-3 text-gray-600">
                        {new Date(offer.created_at).toLocaleDateString(
                          "en-IN",
                          {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          }
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-gray-900">
              Smart Material Matches
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Listings ranked using this business's polymer compatibility,
              processing capacity, and business location.
            </p>
          </div>

          <Link
            href={`/dashboard/recycler/capabilities${businessQuery}`}
            className="text-sm font-semibold text-emerald-700 hover:underline"
          >
            Edit Capabilities →
          </Link>
        </div>

        {!capabilities ? (
          <div className="mt-5 rounded-xl bg-amber-50 p-5">
            <h3 className="font-semibold text-amber-900">
              Configure your recycler profile
            </h3>
            <p className="mt-2 text-sm text-amber-800">
              Add your supported polymers, monthly processing capacity, and
              processing methods to activate material matching.
            </p>
            <Link
              href={`/dashboard/recycler/capabilities${businessQuery}`}
              className="mt-4 inline-block rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white"
            >
              Set Up Capabilities
            </Link>
          </div>
        ) : matches.length === 0 ? (
          <div className="mt-5 rounded-xl bg-gray-50 p-5 text-sm text-gray-600">
            No compatible matches are available right now. Check your
            capabilities or browse all available waste listings below.
          </div>
        ) : (
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {matches.slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-gray-200 p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-gray-900">
                      {item.material_name}
                    </h3>
                    <p className="mt-1 text-sm text-gray-500">
                      {item.polymer_type} ·{" "}
                      {item.generator?.business_name || "Generator"}
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-bold text-emerald-800">
                    {item.score}% match
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-gray-500">Quantity</p>
                    <p className="font-semibold text-gray-900">
                      {Number(item.quantity_kg).toLocaleString("en-IN")} kg
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-500">Location</p>
                    <p className="font-semibold text-gray-900">
                      {item.city || item.generator?.city || "Not specified"}
                    </p>
                  </div>
                </div>

                <div className="mt-4 space-y-1 text-xs text-gray-600">
                  <p>{item.polymerMatch ? "✓" : "○"} Polymer compatibility</p>
                  <p>{item.capacityMatch ? "✓" : "○"} Capacity compatibility</p>
                  <p>{item.locationMatch ? "✓" : "○"} Same-city location</p>
                </div>

                <Link
                  href={`/dashboard/recycler/materials/${item.id}${businessQuery}`}
                  className="mt-5 block rounded-lg bg-emerald-700 px-4 py-3 text-center text-sm font-semibold text-white hover:bg-emerald-800"
                >
                  View Details & Make Offer →
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-gray-900">
              All Available Waste Materials
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Browse active waste listings from generators.
            </p>
          </div>
          <span className="rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-700">
            {availableMaterials.length} listings
          </span>
        </div>

        {availableMaterials.length === 0 ? (
          <p className="mt-5 rounded-xl bg-gray-50 p-5 text-sm text-gray-600">
            No active waste listings are available at the moment.
          </p>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[650px] text-left text-sm">
              <thead className="border-b bg-gray-50 text-gray-600">
                <tr>
                  <th className="p-3">Material</th>
                  <th className="p-3">Polymer</th>
                  <th className="p-3">Quantity</th>
                  <th className="p-3">Generator</th>
                  <th className="p-3">Location</th>
                  <th className="p-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {availableMaterials.map((item) => {
                  const generator = businessMap.get(item.business_id);

                  return (
                    <tr key={item.id} className="border-b last:border-0">
                      <td className="p-3 font-medium text-gray-900">
                        {item.material_name}
                      </td>
                      <td className="p-3">{item.polymer_type}</td>
                      <td className="p-3">
                        {Number(item.quantity_kg).toLocaleString("en-IN")} kg
                      </td>
                      <td className="p-3">
                        {generator?.business_name || "Generator"}
                      </td>
                      <td className="p-3">
                        {item.city || generator?.city || "Not specified"}
                      </td>
                      <td className="p-3">
                        <Link
                          href={`/dashboard/recycler/materials/${item.id}${businessQuery}`}
                          className="font-semibold text-emerald-700 hover:underline"
                        >
                          View →
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <Link
          href={`/dashboard/recycler/capabilities${businessQuery}`}
          className="rounded-xl border border-gray-200 bg-white p-5 hover:border-emerald-500"
        >
          <h3 className="font-bold text-gray-900">Processing Capabilities</h3>
          <p className="mt-2 text-sm text-gray-500">
            Manage polymers, capacity, and processing methods.
          </p>
        </Link>

        <Link
          href={`/dashboard/recycler/offers${businessQuery}`}
          className="rounded-xl border border-gray-200 bg-white p-5 hover:border-emerald-500"
        >
          <h3 className="font-bold text-gray-900">Incoming Offers</h3>
          <p className="mt-2 text-sm text-gray-500">
            Review purchase offers received for your recovered materials.
          </p>
        </Link>

        <Link
          href={`/dashboard/transactions${businessQuery}`}
          className="rounded-xl border border-gray-200 bg-white p-5 hover:border-emerald-500"
        >
          <h3 className="font-bold text-gray-900">Transactions</h3>
          <p className="mt-2 text-sm text-gray-500">
            Track confirmed deals and pickup progress.
          </p>
        </Link>
      </section>
    </main>
  );
}
