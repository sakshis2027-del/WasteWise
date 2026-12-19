
"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";

export default function LoginPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");
    setLoading(true);

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setMessage(error.message);
      setLoading(false);
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", data.user.id)
      .single();

    setLoading(false);

    if (profileError || !profile) {
      setMessage("Your user profile could not be found. Please contact support.");
      await supabase.auth.signOut();
      return;
    }

    if (profile.role === "generator") {
      router.push("/dashboard/generator");
    } else if (profile.role === "recycler") {
      router.push("/dashboard/recycler");
    } else if (profile.role === "buyer") {
      router.push("/dashboard/buyer");
    } else {
      setMessage("Your account has an unrecognised role.");
      await supabase.auth.signOut();
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#071b17] p-6">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#102923] p-8 shadow-2xl">

        <p className="text-sm font-semibold tracking-widest text-emerald-400">
          WASTEWISE
        </p>

        <h1 className="mt-5 text-3xl font-bold text-white">
          Welcome back
        </h1>

        <p className="mt-2 text-sm text-gray-400">
          Sign in to your circular materials workspace.
        </p>

        <form onSubmit={handleLogin} className="mt-8 space-y-5">

          <div>
            <label className="mb-2 block text-sm text-gray-300">
              Email address
            </label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              className="w-full rounded-lg border border-white/10 bg-[#071b17] p-3 text-white outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm text-gray-300">
              Password
            </label>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full rounded-lg border border-white/10 bg-[#071b17] p-3 text-white outline-none focus:border-emerald-500"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-emerald-500 p-3 font-semibold text-[#071b17] transition hover:bg-emerald-400 disabled:opacity-50"
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>

        </form>

        {message && (
          <p className="mt-5 text-sm text-red-300">
            {message}
          </p>
        )}

        <p className="mt-6 text-center text-sm text-gray-400">
          Don&apos;t have an account?{" "}
          <button
            onClick={() => router.push("/signup")}
            className="font-semibold text-emerald-400 hover:underline"
          >
            Register
          </button>
        </p>

      </div>
    </main>
  );
}
