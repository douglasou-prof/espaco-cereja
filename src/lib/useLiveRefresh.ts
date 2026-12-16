"use client";

import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * Mantém a tela atualizada em tempo real.
 * - Escuta mudanças nas tabelas informadas (Supabase Realtime) e recarrega.
 * - Como reforço, recarrega a cada `pollMs` enquanto a aba estiver visível
 *   (cobre o caso de o Realtime estar desligado no projeto).
 */
export function useLiveRefresh(
  refresh: () => unknown,
  tables: string[],
  pollMs = 20000,
) {
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | null = null;

    const run = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        if (document.visibilityState === "visible") refreshRef.current();
      }, 300);
    };

    const channel = supabase.channel(`live-${tables.join("-")}-${Math.random().toString(36).slice(2)}`);
    tables.forEach((table) => {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, run);
    });
    channel.subscribe();

    const interval = window.setInterval(run, pollMs);
    const onVisible = () => {
      if (document.visibilityState === "visible") run();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);

    return () => {
      if (timer) clearTimeout(timer);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      supabase.removeChannel(channel);
    };
  }, [tables.join(","), pollMs]); // eslint-disable-line react-hooks/exhaustive-deps
}
