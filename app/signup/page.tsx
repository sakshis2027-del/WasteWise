
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";

export default function SignupPage() {
  const router = useRouter();
  const supabase = createClient();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("generator");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSignup(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");
    setLoading(true);

    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          role,
        },
      },
    });

    setLoading(false);

    if (error) {
      setMessage(error.message);
      return;
    }

    setMessage(
      "Registration submitted! Check your email to confirm your account."
    );
  }

  return (
    <main className="min-h-screen bg-[#071b17] flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#102923] p-8 shadow-2xl">
        <p className="text-sm font-semibold tracking-widest text-emerald-400">
          WASTEWISE
        </p>

        <h1 className="mt-5 text-3xl font-bold text-white">
          Create your account
        </h1>

        <p className="mt-2 text-sm text-gray-400">
          Join the industrial circular materials network.
        </p>

        <form onSubmit={handleSignup} className="mt-8 space-y-5">
          <div>
            <label className="mb-2 block text-sm text-gray-300">
              Full name
            </label>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#071b17] p-3 text-white outline-none focus:border-emerald-500"
              placeholder="Enter your full name"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm text-gray-300">
              Business email
            </label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#071b17] p-3 text-white outline-none focus:border-emerald-500"
              placeholder="name@company.com"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm text-gray-300">
              Password
            </label>
            <input
              required
              type="password"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#071b17] p-3 text-white outline-none focus:border-emerald-500"
              placeholder="Minimum 8 characters"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm text-gray-300">
              I am registering as
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#071b17] p-3 text-white outline-none focus:border-emerald-500"
            >
              <option value="generator">Industrial waste generator</option>
              <option value="recycler">Recycler / processor</option>
              <option value="buyer">Recovered material buyer</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-emerald-500 p-3 font-semibold text-[#071b17] transition hover:bg-emerald-400 disabled:opacity-50"
          >
            {loading ? "Creating account..." : "Create account"}
          </button>
        </form>

        {message && (
          <p className="mt-5 text-sm text-emerald-300">{message}</p>
        )}

        <p className="mt-6 text-center text-sm text-gray-400">
          Already registered?{" "}
          <button
            onClick={() => router.push("/login")}
            className="font-semibold text-emerald-400 hover:underline"
          >
            Sign in
          </button>
        </p>
      </div>
    </main>
  );
}
