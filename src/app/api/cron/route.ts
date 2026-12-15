import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

/**
 * Rotina diária (Vercel Cron):
 * 1. Mantém o projeto do Supabase ativo (evita pausa por inatividade no plano gratuito).
 * 2. Apaga reservas mais antigas que o período de retenção configurado.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");

  if (secret && authorization !== `Bearer ${secret}`) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    return Response.json({ ok: true, skipped: "sem chave de serviço" });
  }

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.rpc("enforce_retention");

  if (error) {
    return Response.json({ ok: false, error: error.message }, { status: 500 });
  }

  return Response.json({ ok: true, result: data });
}
