"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type EventKey =
  | "offer_received"
  | "offer_accepted"
  | "offer_rejected"
  | "payment_success";

type Business = {
  id: string;
  business_name: string;
  plan: string;
  hasAccess: boolean;
};

type Rule = {
  business_id: string;
  event_key: EventKey;
  enabled: boolean;
};

const AUTOMATIONS: {
  key: EventKey;
  title: string;
  description: string;
}[] = [
  {
    key: "offer_received",
    title: "New offer received",
    description:
      "Notify the business when a buyer submits an offer on one of its listings.",
  },
  {
    key: "offer_accepted",
    title: "Offer accepted",
    description:
      "Notify the buyer and seller when an offer is accepted.",
  },
  {
    key: "offer_rejected",
    title: "Offer rejected",
    description:
      "Notify the buyer and seller when an offer is rejected.",
  },
  {
    key: "payment_success",
    title: "Payment successful",
    description:
      "Notify the buyer and seller when a transaction payment is verified successfully.",
  },
];

export default function WorkflowAutomationClient() {
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [selectedBusinessId, setSelectedBusinessId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<EventKey | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/workflow-automation", {
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not load settings.");
      }

      const loadedBusinesses: Business[] = result.businesses || [];
      const loadedRules: Rule[] = result.rules || [];

      setBusinesses(loadedBusinesses);
      setRules(loadedRules);

      setSelectedBusinessId((current) => {
        if (
          current &&
          loadedBusinesses.some((business) => business.id === current)
        ) {
          return current;
        }

        const enterpriseBusiness = loadedBusinesses.find(
          (business) => business.hasAccess
        );

        return (
          enterpriseBusiness?.id ||
          loadedBusinesses[0]?.id ||
          ""
        );
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load workflow settings."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const selectedBusiness = useMemo(
    () =>
      businesses.find(
        (business) => business.id === selectedBusinessId
      ),
    [businesses, selectedBusinessId]
  );

  const enabledCount = useMemo(
    () =>
      AUTOMATIONS.filter((automation) =>
        rules.some(
          (rule) =>
            rule.business_id === selectedBusinessId &&
            rule.event_key === automation.key &&
            rule.enabled
        )
      ).length,
    [rules, selectedBusinessId]
  );

  function isEnabled(eventKey: EventKey) {
    return rules.some(
      (rule) =>
        rule.business_id === selectedBusinessId &&
        rule.event_key === eventKey &&
        rule.enabled
    );
  }

  async function toggleAutomation(eventKey: EventKey) {
    if (!selectedBusinessId || !selectedBusiness?.hasAccess) {
      return;
    }

    const nextEnabled = !isEnabled(eventKey);

    setSaving(eventKey);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/workflow-automation", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          businessId: selectedBusinessId,
          eventKey,
          enabled: nextEnabled,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not update automation.");
      }

      setRules((current) => {
        const existing = current.filter(
          (rule) =>
            !(
              rule.business_id === selectedBusinessId &&
              rule.event_key === eventKey
            )
        );

        return [
          ...existing,
          {
            business_id: selectedBusinessId,
            event_key: eventKey,
            enabled: nextEnabled,
          },
        ];
      });

      setNotice(result.message || "Automation settings updated.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not update automation."
      );
    } finally {
      setSaving(null);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-8">
        <p className="text-sm text-gray-500">
          Loading workflow automation settings...
        </p>
      </div>
    );
  }

  if (businesses.length === 0) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-8">
        <h1 className="text-2xl font-bold text-gray-900">
          Workflow Automation
        </h1>
        <p className="mt-3 text-gray-600">
          Create a business profile before configuring workflow automation.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">
          Enterprise feature
        </p>
        <h1 className="mt-1 text-3xl font-bold text-gray-900">
          Workflow Automation
        </h1>
        <p className="mt-2 text-gray-600">
          Automatically generate in-app notifications when important
          marketplace and payment events occur.
        </p>
      </div>

      {businesses.length > 1 && (
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <label
            htmlFor="workflow-business"
            className="mb-2 block text-sm font-semibold text-gray-700"
          >
            Select business
          </label>

          <select
            id="workflow-business"
            value={selectedBusinessId}
            onChange={(event) => {
              setSelectedBusinessId(event.target.value);
              setNotice("");
              setError("");
            }}
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-3 text-sm"
          >
            {businesses.map((business) => (
              <option key={business.id} value={business.id}>
                {business.business_name} — {business.plan}
              </option>
            ))}
          </select>
        </div>
      )}

      {!selectedBusiness?.hasAccess ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6">
          <h2 className="text-lg font-bold text-gray-900">
            Enterprise subscription required
          </h2>
          <p className="mt-2 text-sm text-gray-700">
            Workflow Automation is available only with an active
            Enterprise subscription. Upgrade your selected business
            to configure automated notifications.
          </p>
          <a
            href="/dashboard/plans"
            className="mt-4 inline-block rounded-lg bg-emerald-700 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            View subscription plans
          </a>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <p className="text-sm text-gray-500">Available automations</p>
              <p className="mt-2 text-3xl font-bold text-gray-900">4</p>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <p className="text-sm text-gray-500">Enabled automations</p>
              <p className="mt-2 text-3xl font-bold text-emerald-700">
                {enabledCount}
              </p>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <p className="text-sm text-gray-500">Notification channel</p>
              <p className="mt-2 text-lg font-bold text-gray-900">
                In-app
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-6">
            <div className="mb-5">
              <h2 className="text-xl font-bold text-gray-900">
                Automation rules
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                Enable the events for which this business should
                automatically receive notifications.
              </p>
            </div>

            <div className="space-y-4">
              {AUTOMATIONS.map((automation) => {
                const enabled = isEnabled(automation.key);
                const isSaving = saving === automation.key;

                return (
                  <div
                    key={automation.key}
                    className="flex flex-col gap-4 rounded-lg border border-gray-200 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex-1">
                      <h3 className="font-semibold text-gray-900">
                        {automation.title}
                      </h3>
                      <p className="mt-1 text-sm text-gray-500">
                        {automation.description}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className={`text-sm font-semibold ${
                          enabled ? "text-emerald-700" : "text-gray-500"
                        }`}
                      >
                        {enabled ? "Enabled" : "Disabled"}
                      </span>

                      <button
                        type="button"
                        disabled={saving !== null}
                        onClick={() =>
                          void toggleAutomation(automation.key)
                        }
                        aria-label={`${
                          enabled ? "Disable" : "Enable"
                        } ${automation.title}`}
                        aria-pressed={enabled}
                        className={`relative inline-flex h-7 w-12 items-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-50 ${
                          enabled ? "bg-emerald-600" : "bg-gray-300"
                        }`}
                      >
                        <span
                          className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${
                            enabled ? "translate-x-6" : "translate-x-1"
                          }`}
                        />
                      </button>

                      {isSaving && (
                        <span className="text-xs text-gray-500">
                          Saving...
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
            Automations create notifications in your existing Notifications
            area. They only run for events that occur after the relevant
            automation has been enabled.
          </div>
        </>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          {notice}
        </div>
      )}

      <button
        type="button"
        onClick={() => void loadSettings()}
        className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
      >
        Refresh settings
      </button>
    </div>
  );
}