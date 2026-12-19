
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase-server";

export const instant = false;

export default async function BuyerDashboard() {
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

  if (!profile) redirect("/login");

  if (profile.role !== "buyer") {
    redirect(`/dashboard/${profile.role}`);
  }

  const { data: business } = await supabase
    .from("businesses")
    .select("business_name, city, state")
    .eq("owner_user_id", user.id)
    .maybeSingle();

  const { data: materials, error } = await supabase
    .from("materials")
    .select(`
      id,
      material_name,
      polymer_type,
      quantity_kg,
      quality,
      city,
      state,
      indicative_price_per_kg,
      available_from,
      businesses (
        business_name,
        city,
        state
      )
    `)
    .eq("listing_type", "recovered_material")
    .eq("status", "active")
    .order("created_at", { ascending: false });

  const { count: offerCount } = await supabase
    .from("offers")
    .select("*", { count: "exact", head: true })
    .eq("submitted_by", user.id);

  const listings = materials || [];

  const totalQuantity = listings.reduce(
    (sum, item) => sum + Number(item.quantity_kg),
    0
  );

  const averagePrice =
    listings.length > 0
      ? listings.reduce(
          (sum, item) =>
            sum + Number(item.indicative_price_per_kg || 0),
          0
        ) / listings.length
      : 0;

  return (
    <main
      style={{
        minHeight: "100vh",
        padding: "35px",
        background: "#f3f7f4",
        color: "#172b23",
      }}
    >
      <div style={{ maxWidth: "1200px", margin: "auto" }}>
        <section>
          <h1 style={{ fontSize: "29px", fontWeight: 800 }}>
            Buyer Marketplace
          </h1>

          <h2 style={{ fontSize: "22px", fontWeight: 700, marginTop: "22px" }}>
            Welcome, {profile.full_name}
          </h2>

          <p style={{ color: "#64748b", marginTop: "7px" }}>
            {business
              ? `${business.business_name} · ${business.city}, ${business.state}`
              : "Complete your buyer business profile to get started."}
          </p>

          <p style={{ color: "#64748b", marginTop: "9px" }}>
            Discover recovered plastic materials and connect with recyclers
            offering materials that meet your sourcing requirements.
          </p>

          {!business && (
            <Link
              href="/onboarding/business"
              style={{
                display: "inline-block",
                marginTop: "17px",
                background: "#176b43",
                color: "white",
                padding: "11px 17px",
                borderRadius: "8px",
                textDecoration: "none",
                fontWeight: 600,
              }}
            >
              Complete Business Profile
            </Link>
          )}
        </section>

        <section
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: "18px",
            marginTop: "30px",
          }}
        >
          {[
            {
              label: "Available Recovered Materials",
              value: listings.length,
            },
            {
              label: "Available Material Quantity",
              value: `${totalQuantity.toLocaleString("en-IN")} kg`,
            },
            {
              label: "Average Indicative Price",
              value:
                averagePrice > 0
                  ? `₹${averagePrice.toFixed(2)}/kg`
                  : "Not available",
            },
            {
              label: "Purchase Offers Submitted",
              value: offerCount ?? 0,
            },
          ].map((item) => (
            <div
              key={item.label}
              style={{
                background: "white",
                padding: "23px",
                borderRadius: "13px",
                boxShadow: "0 3px 12px rgba(0,0,0,0.04)",
              }}
            >
              <p style={{ color: "#64748b", fontSize: "13px" }}>
                {item.label}
              </p>
              <h3
                style={{
                  fontSize: "24px",
                  fontWeight: 800,
                  marginTop: "12px",
                }}
              >
                {item.value}
              </h3>
            </div>
          ))}
        </section>

        <section
          style={{
            marginTop: "35px",
            background: "white",
            padding: "25px",
            borderRadius: "14px",
          }}
        >
          <h2 style={{ fontSize: "21px", fontWeight: 700 }}>
            Recovered Material Marketplace
          </h2>

          <p style={{ color: "#64748b", marginTop: "7px" }}>
            Browse recycled and recovered plastic materials available
            from registered businesses on WasteWise.
          </p>

          {error ? (
            <div
              style={{
                marginTop: "22px",
                padding: "15px",
                background: "#fef2f2",
                borderRadius: "9px",
                color: "#b91c1c",
              }}
            >
              Could not load materials: {error.message}
            </div>
          ) : listings.length === 0 ? (
            <div
              style={{
                marginTop: "22px",
                padding: "25px",
                background: "#f0fdf4",
                borderRadius: "10px",
              }}
            >
              <h3 style={{ fontWeight: 700 }}>
                No recovered materials listed yet
              </h3>
              <p style={{ color: "#64748b", marginTop: "8px", lineHeight: 1.6 }}>
                Recovered materials will appear here when recyclers publish
                their available output.
              </p>
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
                gap: "18px",
                marginTop: "23px",
              }}
            >
              {listings.map((item) => {
                const supplier = Array.isArray(item.businesses)
                  ? item.businesses[0]
                  : item.businesses;

                return (
                  <div
                    key={item.id}
                    style={{
                      border: "1px solid #e2e8f0",
                      borderRadius: "12px",
                      padding: "20px",
                    }}
                  >
                    <span
                      style={{
                        background: "#dcfce7",
                        color: "#166534",
                        padding: "5px 9px",
                        borderRadius: "20px",
                        fontSize: "11px",
                        fontWeight: 700,
                      }}
                    >
                      RECOVERED MATERIAL
                    </span>

                    <h3
                      style={{
                        fontSize: "19px",
                        fontWeight: 700,
                        marginTop: "16px",
                      }}
                    >
                      {item.material_name}
                    </h3>

                    <p style={{ color: "#64748b", marginTop: "7px" }}>
                      Polymer: {item.polymer_type}
                    </p>

                    <p style={{ marginTop: "12px" }}>
                      <strong>Available quantity:</strong>{" "}
                      {Number(item.quantity_kg).toLocaleString("en-IN")} kg
                    </p>

                    <p style={{ marginTop: "7px" }}>
                      <strong>Quality:</strong>{" "}
                      {item.quality || "Not specified"}
                    </p>

                    <p style={{ marginTop: "7px" }}>
                      <strong>Supplier:</strong>{" "}
                      {supplier?.business_name || "Business"}
                    </p>

                    <p style={{ marginTop: "7px" }}>
                      <strong>Location:</strong>{" "}
                      {item.city}, {item.state}
                    </p>

                    <p style={{ marginTop: "7px" }}>
                      <strong>Indicative price:</strong>{" "}
                      {item.indicative_price_per_kg != null
                        ? `₹${Number(item.indicative_price_per_kg).toLocaleString("en-IN")}/kg`
                        : "Not specified"}
                    </p>

                    <Link
                      href={`/dashboard/buyer/materials/${item.id}`}
                      style={{
                        display: "block",
                        marginTop: "20px",
                        padding: "12px",
                        background: "#176b43",
                        color: "white",
                        borderRadius: "8px",
                        textAlign: "center",
                        textDecoration: "none",
                        fontWeight: 700,
                      }}
                    >
                      View Details & Make Offer →
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
