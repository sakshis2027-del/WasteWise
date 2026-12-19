
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase-server";
import { getSubscriptionAccess } from "@/lib/subscription";

const COOKIE_NAME = "wastewise_active_business_id";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

export async function GET() {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please log in." },
        { status: 401 }
      );
    }

    const { data: businesses, error } = await supabase
      .from("businesses")
      .select("id, business_name, business_type, city, state, created_at")
      .eq("owner_user_id", user.id)
      .order("created_at", { ascending: true });

    if (error) throw error;

    const businessList = businesses || [];
    const primaryBusiness = businessList[0] || null;

    const cookieStore = await cookies();
    const cookieId = cookieStore.get(COOKIE_NAME)?.value;

    const activeBusiness =
      businessList.find((business) => business.id === cookieId) ||
      primaryBusiness;

    const access = await getSubscriptionAccess();
    const hasMultiLocation =
      access.features.multi_location === true;

    return NextResponse.json({
      businesses: businessList,
      activeBusiness,
      hasMultiLocation,
    });
  } catch (error) {
    console.error("Active location GET error:", error);

    return NextResponse.json(
      { error: "Could not load business locations." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please log in." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const businessId = String(body.businessId || "").trim();

    if (!businessId) {
      return NextResponse.json(
        { error: "Select a valid business location." },
        { status: 400 }
      );
    }

    const { data: businesses, error } = await supabase
      .from("businesses")
      .select("id, business_name, business_type, city, state, created_at")
      .eq("owner_user_id", user.id)
      .order("created_at", { ascending: true });

    if (error) throw error;

    const businessList = businesses || [];

    const selectedBusiness = businessList.find(
      (business) => business.id === businessId
    );

    // Ownership verification: never accept a business ID from another user.
    if (!selectedBusiness) {
      return NextResponse.json(
        { error: "This business location does not belong to your account." },
        { status: 403 }
      );
    }

    const primaryBusiness = businessList[0];

    if (!primaryBusiness) {
      return NextResponse.json(
        { error: "No registered business was found." },
        { status: 404 }
      );
    }

    const access = await getSubscriptionAccess();

    // The primary business remains the source of subscription entitlement.
    if (
      selectedBusiness.id !== primaryBusiness.id &&
      access.features.multi_location !== true
    ) {
      return NextResponse.json(
        { error: "Multi-location switching requires the Enterprise plan." },
        { status: 403 }
      );
    }

    const cookieStore = await cookies();

    cookieStore.set(COOKIE_NAME, selectedBusiness.id, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: COOKIE_MAX_AGE,
    });

    return NextResponse.json({
      success: true,
      activeBusiness: selectedBusiness,
    });
  } catch (error) {
    console.error("Active location POST error:", error);

    return NextResponse.json(
      { error: "Could not switch business location." },
      { status: 500 }
    );
  }
}
