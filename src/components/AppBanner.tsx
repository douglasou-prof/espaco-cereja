"use client";

import { useEffect, useState } from "react";
import { Megaphone, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { todayISO } from "@/lib/utils";

/** Aviso rápido escrito pelo administrador, mostrado no topo de todas as telas do app. */
export function AppBanner() {
  const [text, setText] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    supabase
      .rpc("app_public_info")
      .then(({ data }) => {
        const row = data as {
          banner_text: string | null;
          banner_active: boolean;
          banner_until: string | null;
        } | null;
        if (!row?.banner_active || !row.banner_text?.trim()) return;
        if (row.banner_until && row.banner_until < todayISO()) return;
        const key = `banner-${row.banner_text}`;
        if (window.sessionStorage.getItem(key) === "hidden") return;
        setText(row.banner_text.trim());
      });
  }, []);

  if (!text || hidden) return null;

  return (
    <div className="bg-amber-100 text-amber-900">
      <div className="mx-auto flex max-w-6xl items-start gap-2 px-4 py-2 text-sm">
        <Megaphone className="mt-0.5 h-4 w-4 shrink-0" />
        <p className="min-w-0 flex-1 whitespace-pre-line">{text}</p>
        <button
          type="button"
          aria-label="Fechar aviso"
          className="rounded p-1 hover:bg-amber-200"
          onClick={() => {
            window.sessionStorage.setItem(`banner-${text}`, "hidden");
            setHidden(true);
          }}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
