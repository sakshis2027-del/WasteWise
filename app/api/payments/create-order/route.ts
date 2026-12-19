
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server";
import { createAdminClient } from "@/lib/supabase-admin";

export const instant = false;

export async function POST(request: Request) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }

    const body = await request.json();
    const transactionId = body?.transactionId;

    if (
      typeof transactionId !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(transactionId)
    ) {
      return NextResponse.json(
        { error: "Invalid transaction ID." },
        { status: 400 }
      );
    }

    const { data: transaction, error: transactionError } = await supabase
      .from("transactions")
      .select("id, buyer_business_id, total_amount, payment_status")
      .eq("id", transactionId)
      .maybeSingle();

    if (transactionError || !transaction) {
      return NextResponse.json(
        { error: "Transaction not found." },
        { status: 404 }
      );
    }

    const { data: business, error: businessError } = await supabase
      .from("businesses")
      .select("id")
      .eq("id", transaction.buyer_business_id)
      .eq("owner_user_id", user.id)
      .maybeSingle();

    if (businessError || !business) {
      return NextResponse.json(
        { error: "You are not authorised to pay for this transaction." },
        { status: 403 }
      );
    }

    if (transaction.payment_status === "success") {
      return NextResponse.json(
        { error: "This transaction is already paid." },
        { status: 400 }
      );
    }

    if (transaction.payment_status === "pending") {
      return NextResponse.json(
        { error: "A payment order is already pending. Please verify it first." },
        { status: 409 }
      );
    }

    const amount = Number(transaction.total_amount);

    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "Invalid transaction amount." },
        { status: 400 }
      );
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name, phone")
      .eq("id", user.id)
      .maybeSingle();

    const phone = (profile?.phone || "").replace(/\D/g, "");

    if (!/^\d{10}$/.test(phone)) {
      return NextResponse.json(
        { error: "Please add a valid 10-digit phone number to your profile." },
        { status: 400 }
      );
    }

    const clientId = process.env.CASHFREE_CLIENT_ID;
    const clientSecret = process.env.CASHFREE_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      return NextResponse.json(
        { error: "Cashfree credentials are not configured." },
        { status: 500 }
      );
    }

    const orderId = `ww_${transaction.id.replace(/-/g, "").slice(0, 20)}_${Date.now()
      .toString()
      .slice(-8)}`;

    const origin = new URL(request.url).origin;

    const cashfreeResponse = await fetch(
      "https://sandbox.cashfree.com/pg/orders",
      {
        method: "POST",
        headers: {
          "x-client-id": clientId,
          "x-client-secret": clientSecret,
          "x-api-version": "2025-01-01",
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          order_id: orderId,
          order_amount: Number(amount.toFixed(2)),
          order_currency: "INR",
          customer_details: {
            customer_id: user.id,
            customer_name: profile?.full_name || "WasteWise Customer",
            customer_email: user.email || "customer@example.com",
            customer_phone: phone,
          },
          order_meta: {
            return_url: `${origin}/dashboard/transactions?cashfree_order_id=${orderId}`,
          },
        }),
        cache: "no-store",
      }
    );

    const cashfreeData = await cashfreeResponse.json();

    if (!cashfreeResponse.ok || !cashfreeData.payment_session_id) {
      console.error("Cashfree order creation failed:", cashfreeData);
      return NextResponse.json(
        { error: cashfreeData.message || "Cashfree could not create the order." },
        { status: 502 }
      );
    }

    // Only trusted server-side code writes payment fields.
    const admin = createAdminClient();

    const { data: updatedTransaction, error: updateError } = await admin
      .from("transactions")
      .update({
        payment_status: "pending",
        cashfree_order_id: orderId,
      })
      .eq("id", transaction.id)
      .eq("buyer_business_id", business.id)
      .neq("payment_status", "success")
      .select("id")
      .maybeSingle();

    if (updateError || !updatedTransaction) {
      console.error("Transaction payment-order update failed:", updateError);
      return NextResponse.json(
        { error: "Could not save payment order. Please contact support before retrying payment." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      paymentSessionId: cashfreeData.payment_session_id,
      orderId,
    });
  } catch (error) {
    console.error("Create payment order error:", error);
    return NextResponse.json(
      { error: "Unable to create payment order." },
      { status: 500 }
    );
  }
}
