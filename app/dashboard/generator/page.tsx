
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase-server";
import { connection } from "next/server";
import { getActiveBusiness } from "@/lib/active-business";

export const instant = false;

export default async function GeneratorDashboard() {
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

  if (profile.role !== "generator") {
    redirect(`/dashboard/${profile.role}`);
  }

  // Load the currently selected Enterprise business location.
  const business = await getActiveBusiness(user.id);

  // Load only material listings belonging to the active business.
  const materialsResult = business
    ? await supabase
        .from("materials")
        .select("*")
        .eq("business_id", business.id)
        .eq("created_by", user.id)
        .order("created_at", { ascending: false })
    : null;

  const materials = materialsResult?.data || [];
  const materialsError = materialsResult?.error || null;

  const listings = materials;

  const activeListings = listings.filter(
    (item) => item.status === "active"
  );

  const reservedListings = listings.filter(
    (item) => item.status === "reserved"
  );

  const totalQuantity = listings.reduce(
    (sum, item) => sum + Number(item.quantity_kg || 0),
    0
  );

  // Find offers received on this business location's listings.
  const materialIds = listings.map((item) => item.id);

  let incomingOffers: { id: string; status: string }[] = [];
  let offerError = "";

  if (materialIds.length > 0) {
    const { data, error } = await supabase
      .from("offers")
      .select("id, status")
      .in("material_id", materialIds);

    if (error) {
      offerError = error.message;
    } else {
      incomingOffers = data || [];
    }
  }

  const pendingOffers = incomingOffers.filter(
    (offer) => offer.status === "pending"
  ).length;

  const acceptedOffers = incomingOffers.filter(
    (offer) => offer.status === "accepted"
  ).length;

  const rejectedOffers = incomingOffers.filter(
    (offer) => offer.status === "rejected"
  ).length;

  const metrics = [
    {
      label: "Total Listings",
      value: listings.length.toLocaleString("en-IN"),
    },
    {
      label: "Active Listings",
      value: activeListings.length.toLocaleString("en-IN"),
    },
    {
      label: "Reserved Listings",
      value: reservedListings.length.toLocaleString("en-IN"),
    },
    {
      label: "Total Quantity Listed",
      value: `${totalQuantity.toLocaleString("en-IN")} kg`,
    },
    {
      label: "Incoming Offers",
      value: offerError
        ? "Unavailable"
        : incomingOffers.length.toLocaleString("en-IN"),
    },
  ];

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#f3f7f4",
        color: "#172b23",
        padding: "35px",
      }}
    >
      <div style={{ maxWidth: "1200px", margin: "auto" }}>
        <header
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "15px",
          }}
        >
          <div>
            <h1 style={{ fontSize: "30px", fontWeight: 800 }}>
              WasteWise
            </h1>
            <p style={{ color: "#64748b" }}>
              Generator Dashboard
            </p>
          </div>

          <Link
            href="/dashboard/generator/listings/new"
            style={{
              background: "#176b43",
              color: "white",
              padding: "12px 20px",
              borderRadius: "9px",
              textDecoration: "none",
              fontWeight: 600,
            }}
          >
            + Create Material Listing
          </Link>
        </header>

        <section style={{ marginTop: "35px" }}>
          <h2 style={{ fontSize: "23px", fontWeight: 700 }}>
            Welcome, {profile.full_name}
          </h2>

          <p style={{ color: "#64748b", marginTop: "6px" }}>
            {business
              ? `${business.business_name} · ${business.city || "—"}, ${business.state || "—"}`
              : "Complete your business profile to get started."}
          </p>
        </section>

        <section
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
            gap: "18px",
            marginTop: "28px",
          }}
        >
          {metrics.map((item) => (
            <div
              key={item.label}
              style={{
                background: "white",
                padding: "23px",
                borderRadius: "13px",
                boxShadow: "0 3px 12px rgba(0,0,0,0.04)",
              }}
            >
              <p style={{ color: "#64748b", fontSize: "14px" }}>
                {item.label}
              </p>

              <h3
                style={{
                  fontSize: "25px",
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
            marginTop: "25px",
            background: "white",
            padding: "22px 25px",
            borderRadius: "14px",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "12px",
            }}
          >
            <h2 style={{ fontSize: "20px", fontWeight: 700 }}>
              Offer Overview
            </h2>

            <Link
              href="/dashboard/generator/offers"
              style={{
                color: "#176b43",
                textDecoration: "none",
                fontWeight: 600,
              }}
            >
              View Incoming Offers →
            </Link>
          </div>

          {offerError ? (
            <p style={{ color: "#dc2626", marginTop: "15px" }}>
              Could not load offers: {offerError}
            </p>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
                gap: "15px",
                marginTop: "20px",
              }}
            >
              {[
                { label: "Pending", value: pendingOffers },
                { label: "Accepted", value: acceptedOffers },
                { label: "Rejected", value: rejectedOffers },
              ].map((item) => (
                <div
                  key={item.label}
                  style={{
                    background: "#f3f7f4",
                    padding: "17px",
                    borderRadius: "10px",
                  }}
                >
                  <p style={{ color: "#64748b", fontSize: "13px" }}>
                    {item.label}
                  </p>
                  <p
                    style={{
                      fontSize: "23px",
                      fontWeight: 800,
                      marginTop: "7px",
                    }}
                  >
                    {item.value}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section
          style={{
            marginTop: "35px",
            background: "white",
            padding: "25px",
            borderRadius: "14px",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "12px",
            }}
          >
            <h2 style={{ fontSize: "21px", fontWeight: 700 }}>
              Your Material Listings
            </h2>

            <Link
              href="/dashboard/generator/listings/new"
              style={{
                color: "#176b43",
                textDecoration: "none",
                fontWeight: 600,
              }}
            >
              + Add listing
            </Link>
          </div>

          {materialsError ? (
            <p style={{ color: "#dc2626", marginTop: "20px" }}>
              Could not load listings: {materialsError.message}
            </p>
          ) : listings.length === 0 ? (
            <p style={{ color: "#64748b", marginTop: "22px" }}>
              You have not created any material listings for this business location yet.
            </p>
          ) : (
            <div style={{ overflowX: "auto", marginTop: "22px" }}>
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  textAlign: "left",
                }}
              >
                <thead>
                  <tr style={{ background: "#f3f7f4" }}>
                    {[
                      "Material",
                      "Polymer",
                      "Quantity",
                      "Quality",
                      "Location",
                      "Status",
                    ].map((heading) => (
                      <th
                        key={heading}
                        style={{
                          padding: "13px",
                          fontSize: "13px",
                          color: "#64748b",
                        }}
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {listings.map((item) => (
                    <tr
                      key={item.id}
                      style={{ borderBottom: "1px solid #e5e7eb" }}
                    >
                      <td style={{ padding: "15px 13px", fontWeight: 600 }}>
                        {item.material_name}
                      </td>
                      <td style={{ padding: "15px 13px" }}>
                        {item.polymer_type}
                      </td>
                      <td style={{ padding: "15px 13px" }}>
                        {Number(item.quantity_kg).toLocaleString("en-IN")} kg
                      </td>
                      <td style={{ padding: "15px 13px" }}>
                        {item.quality || "—"}
                      </td>
                      <td style={{ padding: "15px 13px" }}>
                        {item.city}, {item.state}
                      </td>
                      <td style={{ padding: "15px 13px" }}>
                        <span
                          style={{
                            background:
                              item.status === "active"
                                ? "#dcfce7"
                                : "#fef3c7",
                            color:
                              item.status === "active"
                                ? "#166534"
                                : "#92400e",
                            padding: "5px 10px",
                            borderRadius: "20px",
                            fontSize: "12px",
                            fontWeight: 600,
                          }}
                        >
                          {item.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <p
          style={{
            marginTop: "25px",
            color: "#94a3b8",
            fontSize: "12px",
            textAlign: "center",
          }}
        >
          WasteWise · Industrial Circular Material Intelligence Platform
        </p>
      </div>
    </main>
  );
}
