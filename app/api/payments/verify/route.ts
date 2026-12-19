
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
    const orderId = body?.orderId;

    if (
      typeof orderId !== "string" ||
      !/^ww_[a-zA-Z0-9_-]+$/.test(orderId)
    ) {
      return NextResponse.json(
        { error: "Invalid order ID." },
        { status: 400 }
      );
    }

    const { data: transaction, error: transactionError } = await supabase
      .from("transactions")
      .select("id, buyer_business_id, cashfree_order_id, payment_status")
      .eq("cashfree_order_id", orderId)
      .maybeSingle();

    if (transactionError || !transaction) {
      return NextResponse.json(
        { error: "Payment order not found." },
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
        { error: "You are not authorised to verify this payment." },
        { status: 403 }
      );
    }

    if (transaction.payment_status === "success") {
      return NextResponse.json({ status: "success" });
    }

    const clientId = process.env.CASHFREE_CLIENT_ID;
    const clientSecret = process.env.CASHFREE_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      return NextResponse.json(
        { error: "Cashfree credentials are missing." },
        { status: 500 }
      );
    }

    const response = await fetch(
      `https://sandbox.cashfree.com/pg/orders/${encodeURIComponent(orderId)}/payments`,
      {
        headers: {
          "x-client-id": clientId,
          "x-client-secret": clientSecret,
          "x-api-version": "2025-01-01",
          Accept: "application/json",
        },
        cache: "no-store",
      }
    );

    const payments = await response.json();

    if (!response.ok) {
      console.error("Cashfree verification failed:", payments);
      return NextResponse.json(
        { error: "Could not verify payment with Cashfree." },
        { status: 502 }
      );
    }

    const successfulPayment = Array.isArray(payments)
      ? payments.find(
          (payment: { payment_status?: string }) =>
            payment.payment_status === "SUCCESS"
        )
      : null;

    if (successfulPayment) {
      const paymentId = successfulPayment.cf_payment_id;

      if (!paymentId) {
        return NextResponse.json(
          { error: "Cashfree returned an invalid payment reference." },
          { status: 502 }
        );
      }

      const admin = createAdminClient();

      const { data: updatedTransaction, error: updateError } = await admin
        .from("transactions")
        .update({
          payment_status: "success",
          cashfree_payment_id: String(paymentId),
          payment_verified_at: new Date().toISOString(),
        })
        .eq("id", transaction.id)
        .eq("buyer_business_id", business.id)
        .eq("cashfree_order_id", orderId)
        .neq("payment_status", "success")
        .select("id")
        .maybeSingle();

      if (updateError) {
        console.error("Supabase payment update failed:", updateError);
        return NextResponse.json(
          { error: "Payment verified, but transaction update failed." },
          { status: 500 }
        );
      }

      // Another verification request may have completed the update first.
      if (!updatedTransaction) {
        const { data: latestTransaction } = await admin
          .from("transactions")
          .select("payment_status")
          .eq("id", transaction.id)
          .maybeSingle();

        if (latestTransaction?.payment_status !== "success") {
          return NextResponse.json(
            { error: "Payment was verified but could not be recorded." },
            { status: 500 }
          );
        }
      }

      return NextResponse.json({ status: "success" });
    }

    const isPending =
      Array.isArray(payments) &&
      payments.some(
        (payment: { payment_status?: string }) =>
          payment.payment_status === "PENDING"
      );

    return NextResponse.json({
      status: isPending ? "pending" : "failed",
    });
  } catch (error) {
    console.error("Payment verification error:", error);
    return NextResponse.json(
      { error: "Payment verification failed." },
      { status: 500 }
    );
  }
}
