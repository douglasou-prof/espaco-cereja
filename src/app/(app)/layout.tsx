import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, email, phone, role, is_approved, created_at")
    .eq("id", user.id)
    .maybeSingle<Profile>();

  if (!profile) redirect("/aguardando");
  if (!profile.is_approved && profile.role !== "admin") redirect("/aguardando");

  return <AppShell profile={profile}>{children}</AppShell>;
}
