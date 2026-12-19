
import "server-only";

import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase-server";

const COOKIE_NAME = "wastewise_active_business_id";

export type ActiveBusiness = {
  id: string;
  business_name: string;
  business_type: string;
  city: string | null;
  state: string | null;
};

export async function getActiveBusiness(
  userId: string
): Promise<ActiveBusiness | null> {
  const supabase = await createClient();

  const { data: businesses, error } = await supabase
    .from("businesses")
    .select("id, business_name, business_type, city, state")
    .eq("owner_user_id", userId)
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message);
  if (!businesses?.length) return null;

  const cookieStore = await cookies();
  const selectedId = cookieStore.get(COOKIE_NAME)?.value;

  const selectedBusiness = businesses.find(
    (business) => business.id === selectedId
  );

  // Invalid or missing selections safely fall back to the primary business.
  return (selectedBusiness || businesses[0]) as ActiveBusiness;
}

export async function getActiveBusinessId(
  userId: string
): Promise<string | null> {
  const business = await getActiveBusiness(userId);
  return business?.id || null;
}
