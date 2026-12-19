
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase-browser";

type Notification = {
  id: string;
  title: string;
  message: string;
  notification_type: string;
  is_read: boolean;
  created_at: string;
};

export default function NotificationsPage() {
  const supabase = useMemo(() => createClient(), []);

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadNotifications = useCallback(async () => {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    setLoading(true);
    setError("");

    if (authError || !user) {
      setError("Please log in to view your notifications.");
      setLoading(false);
      return;
    }

    const { data, error: fetchError } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (fetchError) {
      setError(fetchError.message);
    } else {
      setNotifications(data || []);
    }

    setLoading(false);
  }, [supabase]);

  async function markAsRead(id: string) {
    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", id);

    if (error) {
      setError(error.message);
      return;
    }

    setNotifications((current) =>
      current.map((item) =>
        item.id === id ? { ...item, is_read: true } : item
      )
    );
  }

 useEffect(() => {
  const timer = window.setTimeout(() => {
    void loadNotifications();
  }, 0);

  return () => window.clearTimeout(timer);
}, [loadNotifications]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-6 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-emerald-700">
            WASTEWISE COMMUNICATIONS
          </p>
          <h1 className="mt-2 text-3xl font-bold text-gray-900">
            Notifications
          </h1>
          <p className="mt-2 text-gray-500">
            Stay updated on offers, transactions and weather alerts affecting your business.
          </p>
        </div>

        <button
          onClick={() => void loadNotifications()}
          disabled={loading}
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="rounded-xl border bg-white p-5">
          <p className="text-sm text-gray-500">Total notifications</p>
          <p className="mt-2 text-3xl font-bold text-gray-900">
            {notifications.length}
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5">
          <p className="text-sm text-gray-500">Unread notifications</p>
          <p className="mt-2 text-3xl font-bold text-emerald-700">
            {unreadCount}
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <p className="py-8 text-center text-gray-500">
          Loading notifications...
        </p>
      ) : notifications.length === 0 ? (
        <div className="rounded-2xl border border-dashed p-12 text-center">
          <p className="text-lg font-semibold text-gray-700">
            No notifications yet
          </p>
          <p className="mt-2 text-sm text-gray-500">
            New offers and transaction updates will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map((item) => (
            <div
              key={item.id}
              className={`rounded-xl border p-5 ${
                item.is_read
                  ? "border-gray-200 bg-white"
                  : "border-emerald-200 bg-emerald-50"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-semibold text-gray-900">
                      {item.title}
                    </h2>
                    {!item.is_read && (
                      <span className="rounded-full bg-emerald-700 px-2 py-1 text-xs text-white">
                        New
                      </span>
                    )}
                  </div>

                  <p className="mt-2 text-sm text-gray-600">
                    {item.message}
                  </p>

                  <p className="mt-3 text-xs text-gray-400">
                    {new Date(item.created_at).toLocaleString()}
                  </p>
                </div>

                {!item.is_read && (
                  <button
                    onClick={() => void markAsRead(item.id)}
                    className="text-sm font-medium text-emerald-700 hover:underline"
                  >
                    Mark as read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
