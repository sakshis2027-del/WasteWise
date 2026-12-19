
import { NextResponse } from "next/server";

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    return NextResponse.json({
      success: false,
      message: "Supabase credentials missing."
    });
  }

  try {
    const response = await fetch(
      `${url}/rest/v1/connection_test?select=message`,
      {
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
        },
        cache: "no-store",
      }
    );

    const data = await response.json();

    return NextResponse.json({
      success: response.ok,
      status: response.status,
      data,
    });
  } catch {
    return NextResponse.json({
      success: false,
      message: "Connection failed."
    }, { status: 500 });
  }
}
