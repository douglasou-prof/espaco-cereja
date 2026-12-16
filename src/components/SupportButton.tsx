"use client";

import { usePathname } from "next/navigation";
import { LifeBuoy } from "lucide-react";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { supportLink } from "@/lib/support";

export function SupportButton({ name, className }: { name?: string; className?: string }) {
  const pathname = usePathname();
  const [phone, setPhone] = useState<string | null>(null);
  useEffect(() => {
    const supabase = createClient();
    supabase
      .rpc("app_public_info")
      .then(({ data }) => setPhone((data as { support_whatsapp: string | null } | null)?.support_whatsapp ?? null));
  }, []);
  return (
    <a
      href={supportLink(phone, pathname, name)}
      target="_blank"
      rel="noopener noreferrer"
      className={className ?? "btn w-full text-white"}
      style={{ backgroundColor: "#25D366" }}
    >
      <LifeBuoy className="h-4 w-4" /> Fale com o suporte (WhatsApp)
    </a>
  );
}
