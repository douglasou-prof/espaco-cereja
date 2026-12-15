import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

/**
 * Rotina diária chamada pela Vercel.
 * Faz uma leitura simples no banco para manter o projeto do Supabase ativo
 * (o plano gratuito pausa projetos sem atividade por 7 dias).
 * A limpeza de dados antigos roda dentro do próprio banco, via pg_cron.
 * Se a chave de serviço existir, a retenção também é executada aqui.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");

  if (secret && authorization !== `Bearer ${secret}`) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    return Response.json({ ok: true, skipped: "variáveis do Supabase ausentes" });
  }

  const ping = await fetch(`${url}/rest/v1/spaces?select=id&limit=1`, {
    headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
    cache: "no-store",
  });

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  let retention: unknown = "agendada no banco";

  if (serviceKey) {
    const supabase = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await supabase.rpc("enforce_retention");
    retention = error ? `erro: ${error.message}` : data;
  }

  return Response.json({ ok: ping.ok, status: ping.status, retention });
}
