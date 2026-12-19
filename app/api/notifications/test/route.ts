
import { NextResponse } from "next/server";
import { Resend } from "resend";
import { createClient } from "@/lib/supabase-server";

export async function POST() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user?.email) {
      return NextResponse.json(
        { error: "Please log in before testing email." },
        { status: 401 }
      );
    }

    if (!process.env.RESEND_API_KEY) {
      return NextResponse.json(
        { error: "Resend API key is missing." },
        { status: 500 }
      );
    }

    const resend = new Resend(process.env.RESEND_API_KEY);

    const { data, error: emailError } = await resend.emails.send({
      from: process.env.RESEND_FROM_EMAIL || "WasteWise <onboarding@resend.dev>",
      to: [user.email],
      subject: "WasteWise - Email Notification Test",
      html: `
        <div style="font-family: Arial, sans-serif; padding: 24px; color: #1f2937;">
          <h2 style="color: #047857;">WasteWise Notification Test</h2>
          <p>Your email notification integration is working.</p>
          <p>WasteWise can now send transactional updates for offers and recycling transactions once those workflows are connected.</p>
          <p style="margin-top: 24px;">Regards,<br><strong>WasteWise Team</strong></p>
        </div>
      `,
    });

    if (emailError) {
      return NextResponse.json(
        { error: emailError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Test email sent successfully.",
      id: data?.id,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Email sending failed.",
      },
      { status: 500 }
    );
  }
}
