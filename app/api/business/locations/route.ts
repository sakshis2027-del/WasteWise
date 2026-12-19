
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server";
import { getSubscriptionAccess } from "@/lib/subscription";

export const instant = false;

export async function GET() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Please log in." }, { status: 401 });
  }

  const access = await getSubscriptionAccess();

  if (access.features.multi_location !== true) {
    return NextResponse.json(
      { error: "Multi-location management requires Enterprise." },
      { status: 403 }
    );
  }

  const { data, error } = await supabase
    .from("businesses")
    .select("id, business_name, business_type, city, state, created_at")
    .eq("owner_user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ locations: data || [] });
}

export async function POST(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Please log in." }, { status: 401 });
  }

  const access = await getSubscriptionAccess();

  if (access.features.multi_location !== true) {
    return NextResponse.json(
      { error: "Upgrade to Enterprise to add locations." },
      { status: 403 }
    );
  }

  const body = await request.json();

  const businessName =
    typeof body.business_name === "string" ? body.business_name.trim() : "";
  const city = typeof body.city === "string" ? body.city.trim() : "";
  const state = typeof body.state === "string" ? body.state.trim() : "";

  if (!businessName || !city || !state) {
    return NextResponse.json(
      { error: "Business name, city and state are required." },
      { status: 400 }
    );
  }

  if (
    businessName.length > 120 ||
    city.length > 80 ||
    state.length > 80
  ) {
    return NextResponse.json(
      { error: "One or more fields exceed the allowed length." },
      { status: 400 }
    );
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    return NextResponse.json(
      { error: "Could not verify your account role." },
      { status: 400 }
    );
  }

  const { data: location, error } = await supabase
    .from("businesses")
    .insert({
      owner_user_id: user.id,
      business_name: businessName,
      business_type: profile.role,
      city,
      state,
    })
    .select("id, business_name, business_type, city, state, created_at")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ location }, { status: 201 });
}
