import { redirect } from "next/navigation";
import { AdminNav } from "@/components/AdminNav";
import { createClient } from "@/lib/supabase/server";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_approved")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.role !== "admin") redirect("/agenda");

  return (
    <div className="space-y-4">
      <AdminNav />
      {children}
    </div>
  );
}
