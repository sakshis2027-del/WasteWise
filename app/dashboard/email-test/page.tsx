
"use client";

import { useState } from "react";

export default function NotificationsPage() {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);

  async function sendTestEmail() {
    setLoading(true);
    setMessage("");

    try {
      const response = await fetch("/api/notifications/test", {
        method: "POST",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to send email.");
      }

      setSuccess(true);
      setMessage("Test email sent! Check your inbox.");
    } catch (error) {
      setSuccess(false);
      setMessage(
        error instanceof Error ? error.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-8">
      <div>
        <p className="text-sm font-semibold text-emerald-700">
          WASTEWISE COMMUNICATIONS
        </p>
        <h1 className="mt-2 text-3xl font-bold text-gray-900">
          Email Notifications
        </h1>
        <p className="mt-2 text-gray-500">
          Test the transactional email integration.
        </p>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-gray-900">
          Email integration test
        </h2>
        <p className="mt-2 text-sm text-gray-500">
          A test email will be sent to the email address associated with your
          current login.
        </p>

        <button
          onClick={sendTestEmail}
          disabled={loading}
          className="mt-5 rounded-lg bg-emerald-700 px-6 py-3 font-semibold text-white disabled:opacity-50"
        >
          {loading ? "Sending..." : "Send Test Email"}
        </button>

        {message && (
          <p
            className={`mt-4 text-sm font-medium ${
              success ? "text-emerald-700" : "text-red-600"
            }`}
          >
            {message}
          </p>
        )}
      </div>
    </main>
  );
}
