
"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";

export default function LogoutPage() {
  const router = useRouter();

  useEffect(() => {
    async function logout() {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.replace("/login");
    }

    logout();
  }, [router]);

  return <p style={{ padding: "30px" }}>Logging out...</p>;
}
