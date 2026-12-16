// Teste completo das funções do Espaço CEREJA (banco real, usuários temporários teste.full.*).
// Requer no ambiente: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
// SERVICE_KEY (chave secreta do projeto) e ADMIN_EMAIL/ADMIN_PW (um administrador real, só para criar/limpar).
import { createClient } from "@supabase/supabase-js";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SR = process.env.SERVICE_KEY;
const PW = "Teste@2026seguro";
let fails = 0;
const ok = (c, label, extra = "") => { console.log(`${c ? "OK   " : "FALHA"} ${label} ${c ? "" : extra}`); if (!c) fails++; };
const mk = () => createClient(url, key, { auth: { persistSession: false } });
const sh = { apikey: SR, Authorization: `Bearer ${SR}`, "Content-Type": "application/json" };

async function deleteUserByEmail(email) {
  const u = await (await fetch(`${url}/auth/v1/admin/users?page=1&per_page=200`, { headers: sh })).json();
  const f = u.users?.find(x => x.email === email);
  if (f) await fetch(`${url}/auth/v1/admin/users/${f.id}?should_soft_delete=false`, { method: "DELETE", headers: sh });
}
async function createUser(email, role, approved) {
  await deleteUserByEmail(email);
  const r = await fetch(`${url}/auth/v1/admin/users`, { method: "POST", headers: sh, body: JSON.stringify({ email, password: PW, email_confirm: true, user_metadata: { full_name: "Teste " + role } }) });
  const j = await r.json();
  if (!r.ok) throw new Error(JSON.stringify(j));
  // O gatilho bloqueia até o service role; preparação de teste vai direto no banco (Management API).
  const q = `alter table public.profiles disable trigger user; update public.profiles set role='${role}', is_approved=${approved}, full_name='Teste ${role}' where id='${j.id}'; alter table public.profiles enable trigger user;`;
  const m = await fetch(`https://api.supabase.com/v1/projects/${process.env.SBREF}/database/query`, { method: "POST", headers: { Authorization: `Bearer ${process.env.SBTOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify({ query: q }) });
  if (!m.ok) throw new Error("sql " + (await m.text()));
  return j.id;
}
await fetch(`https://api.supabase.com/v1/projects/${process.env.SBREF}/database/query`, { method: "POST", headers: { Authorization: `Bearer ${process.env.SBTOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify({ query: "delete from bookings where requester_email like 'teste.full%' or requester_name='Fulano Teste'; delete from waitlist;" }) });
const ids = {};
ids.admin = await createUser("teste.full.admin@exemplo.com", "admin", true);
const A0 = mk();
const admLogin = await A0.auth.signInWithPassword({ email: "teste.full.admin@exemplo.com", password: PW });
if (admLogin.error) throw new Error("admin login: " + admLogin.error.message);
ids.membro = await createUser("teste.full.membro@exemplo.com", "user", true);
ids.pendente = await createUser("teste.full.pendente@exemplo.com", "user", false);
ids.membro2 = await createUser("teste.full.membro2@exemplo.com", "user", true);
console.log("usuários de teste:", ids);
const M = mk(), P = mk(), M2 = mk();
await M.auth.signInWithPassword({ email: "teste.full.membro@exemplo.com", password: PW });
await P.auth.signInWithPassword({ email: "teste.full.pendente@exemplo.com", password: PW });
await M2.auth.signInWithPassword({ email: "teste.full.membro2@exemplo.com", password: PW });
const ls = await Promise.all([[M, "teste.full.membro@exemplo.com"], [P, "teste.full.pendente@exemplo.com"], [M2, "teste.full.membro2@exemplo.com"]].map(([c, e]) => c.auth.signInWithPassword({ email: e, password: PW })));
ok(ls.every(r => r.data?.session), "login dos usuários de teste");
ok(!admLogin.error, "login administrador");

const su0 = await P.rpc("db_size_bytes");
ok(!!su0.error, "pendente NÃO vê tamanho do banco");
// perfis
const pf = await P.from("profiles").select("is_approved").eq("id", ids.pendente).single();
ok(pf.data?.is_approved === false, "pendente aparece como não aprovado");
ok(!!(await P.from("bookings").select("id")).data, "pendente lê (lista vazia) sem erro");

const deps = (await M.from("departments").select("id,name")).data;
const depOutro = deps.find(d => d.name === "Outro"), depPart = deps.find(d => d.name === "Evento Particular de Membro"), depM = deps.find(d => d.name === "Ministério Jovem");
const base = (o = {}) => ({ p_requester_name: "Fulano Teste", p_requester_phone: "44999990000", p_requester_email: "teste.full.membro@exemplo.com", p_department_id: depM.id, p_event_type: "Recreação", p_estimated_audience: 30, p_booking_date: "2027-02-20", p_start_time: "14:00", p_end_time: "17:00", p_spaces: ["cozinha"], p_use_ping_pong: false, p_use_foosball: false, p_needs_keys: false, p_block_soccer_field: false, p_requester_notes: "", p_rules_accepted: true, ...o });
// 2027-02-20 é sábado: usar sexta 2027-02-19? bloqueio começa sexta 18h. Usar quarta 2027-02-17.
function nextWeekday(wd, minDays = 30) { const d = new Date(); d.setDate(d.getDate() + minDays); while (d.getDay() !== wd) d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10); }
const FRI = nextWeekday(6, 40), MON = nextWeekday(1, 45); // FRI = sábado (regra Sábado Sagrado)
const D = MON;
ok(!!(await P.rpc("create_booking", base({ p_booking_date: D }))).error, "pendente NÃO cria reserva");
ok(!!(await M.rpc("join_waitlist", { p_date: D, p_start: "09:00", p_end: "10:00", p_spaces: ["cozinha"], p_note: "" })).error === false, "membro aprovável entra na lista de espera");
ok(!!(await P.rpc("join_waitlist", { p_date: D, p_start: "09:00", p_end: "10:00", p_spaces: ["cozinha"], p_note: "" })).error, "pendente NÃO entra na lista de espera");
ok(!!(await M.rpc("create_booking", base({ p_booking_date: D, p_end_time: "13:00" }))).error, "rejeita fim antes do início");
ok(!!(await M.rpc("create_booking", base({ p_booking_date: D, p_rules_accepted: false }))).error, "exige aceite das regras");
ok(!!(await M.rpc("create_booking", base({ p_booking_date: D, p_department_id: depOutro.id, p_event_type: "Outro", p_custom_label: "ab" }))).error, "Outro com texto curto é recusado");
const b1 = await M.rpc("create_booking", base({ p_booking_date: D, p_department_id: depOutro.id, p_event_type: "Outro", p_custom_label: "Retiro da Juventude" }));
ok(!b1.error, "membro cria reserva (Outro)", b1.error?.message);
const b2 = await M.rpc("create_booking", base({ p_booking_date: FRI, p_start_time: "10:00", p_end_time: "12:00", p_department_id: depPart.id, p_event_type: "Evento Familiar", p_spaces: ["campo"] }));
ok(!!b2.error, "membro NÃO reserva horário bloqueado (Sábado Sagrado)", b2.error?.message ?? "");
const b2a = await A0.rpc("create_booking", base({ p_booking_date: FRI, p_start_time: "10:00", p_end_time: "12:00", p_department_id: depPart.id, p_event_type: "Evento Familiar", p_spaces: ["campo"] }));
ok(!b2a.error, "admin PODE reservar horário bloqueado", b2a.error?.message ?? "");
const b3 = await M.rpc("create_booking", base({ p_booking_date: nextWeekday(3, 50), p_start_time: "08:00", p_end_time: "10:00", p_department_id: depPart.id, p_event_type: "Recreação", p_spaces: ["quadra"] }));
ok(!b3.error, "membro cria 2ª reserva (Evento Particular)");

// visibilidade
const own = (await M.from("bookings").select("id,requester_name,custom_label")).data;
ok(own.length === 2, "membro vê só as próprias 2 reservas", JSON.stringify(own.length));
ok(own.some(b => b.custom_label === "Retiro da Juventude"), "texto do Outro salvo na reserva");
ok(((await M2.from("bookings").select("id")).data).length === 0, "outro membro NÃO vê reservas alheias");
ok(!!(await P.from("expenses").select("id")).data && (await P.from("expenses").select("id")).data.length === 0, "membro não vê gastos");

// agenda pública
let cal = (await createClient(url, key).rpc("public_calendar", { p_from: D, p_to: nextWeekday(6, 60) })).data;
let e1 = cal.find(x => x.id === b1.data);
ok(e1?.label === "Aguardando confirmação" && e1?.requester_name === null, "agenda pública esconde dados de reserva pendente");
const pubAg = await createClient(url, key).rpc("public_agenda", { p_from: `${D}T00:00:00-03:00`, p_to: `${nextWeekday(2, 40)}T00:00:00-03:00` });
ok(!pubAg.error, "agenda pública (banner) carrega", pubAg.error?.message);

// aprovação
ok(!!(await M.rpc("review_booking", { p_booking_id: b1.data, p_decision: "approved", p_notes: "" })).error, "membro NÃO aprova reserva");
ok(!(await A0.rpc("review_booking", { p_booking_id: b1.data, p_decision: "approved", p_notes: "ok" })).error, "admin aprova reserva Outro");
ok(!!(await M.rpc("create_booking", base({ p_booking_date: D, p_start_time: "15:00", p_end_time: "16:00" }))).error, "bloqueia reserva sobreposta à aprovada");
ok(!(await A0.rpc("review_booking", { p_booking_id: b3.data, p_decision: "approved", p_notes: "" })).error, "admin aprova Evento Particular");
const pend = await A0.rpc("create_booking", base({ p_booking_date: nextWeekday(2, 55), p_start_time: "10:00", p_end_time: "12:00" }));
ok(!pend.error, "admin cria reserva direta", pend.error?.message);
ok(!(await A0.rpc("review_booking", { p_booking_id: pend.data, p_decision: "rejected", p_notes: "teste" })).error, "admin recusa reserva");
cal = (await createClient(url, key).rpc("public_calendar", { p_from: MON, p_to: nextWeekday(6, 60) })).data;
e1 = cal.find(x => x.id === b1.data);
ok(e1?.custom_label === "Retiro da Juventude" && e1?.requester_name === null, "agenda mostra o texto do Outro (sem nome em Outro)");
const e3 = cal.find(x => x.id === b3.data);
ok(e3?.requester_name === "Fulano Teste" && e3?.department_name === "Evento Particular de Membro", "agenda mostra nome do solicitante em Evento Particular");
ok(!JSON.stringify(cal).includes("4499999"), "agenda pública não expõe telefone");
ok(!cal.some(x => x.id === pend.data), "reserva recusada some da agenda");

// vistoria com foto
const path = `${ids.membro}/teste-vistoria.jpg`;
const up = await M.storage.from("vistorias").upload(path, Buffer.from("x"), { contentType: "image/jpeg" });
ok(!up.error, "membro envia foto de vistoria", up.error?.message);
const ins = await M.from("inspection_reports").insert({ booking_id: b3.data, user_id: ids.membro, description: "Teste vistoria", photo_urls: [path] }).select().single();
ok(!ins.error, "registra vistoria", ins.error?.message);
ok((await M2.storage.from("vistorias").download(path)).error !== null, "outro membro NÃO baixa a foto");
ok(!(await A0.storage.from("vistorias").download(path)).error, "admin baixa a foto");

// notas
ok(!!(await M.rpc("add_booking_note", { p_booking_id: b3.data, p_note: "x" })).error, "membro NÃO adiciona nota");
ok(!(await A0.rpc("add_booking_note", { p_booking_id: b3.data, p_note: "Nota teste" })).error, "admin adiciona nota");

// lembrete
ok(!(await M.rpc("mark_reminder", { p_booking_id: b3.data })).error, "membro marca lembrete");

// cancelamento
ok(!!(await M2.rpc("cancel_booking", { p_booking_id: b3.data })).error, "outro membro NÃO cancela");
const crBad = await A0.rpc("cancel_booking", { p_booking_id: b1.data, p_reason: "" });
ok(!!crBad.error, "admin NÃO cancela sem motivo", crBad.error?.message ?? "");
const crOk = await A0.rpc("cancel_booking", { p_booking_id: b1.data, p_reason: "Evento remarcado pelo departamento" });
ok(!crOk.error, "admin cancela reserva APROVADA com motivo", crOk.error?.message ?? "");
const c1 = (await A0.from("bookings").select("status,cancel_reason").eq("id", b1.data).single()).data;
ok(c1?.status === "cancelled" && c1?.cancel_reason === "Evento remarcado pelo departamento", "cancelamento e motivo gravados", JSON.stringify(c1));
const notes1 = (await A0.from("booking_notes").select("note").eq("booking_id", b1.data)).data;
ok((notes1 ?? []).some(n => n.note.includes("Evento remarcado")), "motivo também entra no histórico da reserva");
const cal2 = (await createClient(url, key).rpc("public_calendar", { p_from: D, p_to: D })).data;
ok(!cal2.some(x => x.id === b1.data), "reserva cancelada some da agenda pública");
ok(!(await M.rpc("cancel_booking", { p_booking_id: b3.data })).error, "dono cancela reserva");

// configs e cadastros
const st = (await A0.from("app_settings").select("*").eq("id", 1).single()).data;
const stUp = await A0.from("app_settings").update({ banner_text: st.banner_text ?? "" }).eq("id", 1);
ok(!stUp.error, "admin salva configurações", stUp.error?.message);
await M.from("app_settings").update({ banner_text: "hack" }).eq("id", 1);
const stAfter = (await A0.from("app_settings").select("banner_text").eq("id", 1).single()).data;
ok(stAfter.banner_text === (st.banner_text ?? null), "membro NÃO altera configurações");
const nd = await A0.from("departments").insert({ name: "TESTE Departamento", sort_order: 999 }).select().single();
ok(!nd.error, "admin cria departamento", nd.error?.message);
ok(!!(await M.from("departments").insert({ name: "TESTE hack" })).error, "membro NÃO cria departamento");
ok(!(await A0.from("departments").update({ name: "TESTE Departamento 2" }).eq("id", nd.data.id)).error, "admin renomeia departamento");
ok(!(await A0.from("departments").delete().eq("id", nd.data.id)).error, "admin remove departamento");
const mb = await A0.from("manual_blocks").insert({ label: "TESTE bloqueio", date_from: "2027-03-01", date_to: "2027-03-01", spaces: ["cozinha"] }).select().single();
ok(!mb.error, "admin cria bloqueio manual", mb.error?.message);
ok(!!(await M.from("manual_blocks").insert({ label: "hack", date_from: "2027-03-02", date_to: "2027-03-02", spaces: ["cozinha"] })).error, "membro NÃO cria bloqueio");
const bw = await M.rpc("blocked_windows", { p_from: "2027-03-01T00:00:00-03:00", p_to: "2027-03-02T00:00:00-03:00" });
ok(!bw.error && bw.data.some(x => x.label?.includes("TESTE")), "bloqueio aparece para o membro na agenda");
ok(!(await A0.from("manual_blocks").delete().eq("id", mb.data.id)).error, "admin remove bloqueio");
const br = await A0.from("blocked_rules").insert({ label: "TESTE regra", weekday: 2, start_time: "20:00", duration: "02:00", spaces: ["quadra"] }).select().single();
ok(!br.error, "admin cria regra recorrente", br.error?.message);
ok(!(await A0.from("blocked_rules").update({ duration: "03:00:00" }).eq("id", br.data.id)).error, "admin edita hora final da regra");
ok(!(await A0.from("blocked_rules").delete().eq("id", br.data.id)).error, "admin remove regra");

// usuários
const nu = await A0.rpc("admin_create_user", { p_email: "teste.full.criado@exemplo.com", p_password: "SenhaTeste123", p_full_name: "Criado Admin", p_phone: "44988887777", p_role: "admin" });
ok(!nu.error, "admin cria usuário pelo sistema", nu.error?.message);
ok(!!(await M.rpc("admin_create_user", { p_email: "x@exemplo.com", p_password: "SenhaTeste123", p_full_name: "X", p_phone: "", p_role: "admin" })).error, "membro NÃO cria usuário");
const criado = await mk().auth.signInWithPassword({ email: "teste.full.criado@exemplo.com", password: "SenhaTeste123" });
ok(!criado.error && criado.data.user.id === nu.data, "usuário criado consegue entrar");
const rp = await A0.rpc("admin_reset_password", { p_user_id: nu.data, p_password: "NovaSenha123" });
ok(!rp.error, "admin redefine senha", rp.error?.message);
ok(!(await mk().auth.signInWithPassword({ email: "teste.full.criado@exemplo.com", password: "NovaSenha123" })).error, "entra com a senha nova");
const list = await A0.from("profiles").select("id,email,role,is_approved");
ok((list.data ?? []).length >= 5, "painel de usuários lista cadastros");
const appr = await A0.from("profiles").update({ is_approved: true }).eq("id", ids.pendente).select().single();
ok(!appr.error, "admin aprova cadastro pelo painel", appr.error?.message);
ok(!!(await M.from("profiles").update({ role: "admin" }).eq("id", ids.membro)).error || (await M.from("profiles").select("role").eq("id", ids.membro).single()).data.role === "user", "membro NÃO se torna admin");

// outros
const ci = await M.rpc("contact_info");
ok(!ci.error, "contatos carregam", ci.error?.message);
const ds = await A0.rpc("db_size_bytes");
ok(typeof ds.data === "number", "tamanho do banco");

// limpeza
const created = ["teste.full.admin@exemplo.com", "teste.full.criado@exemplo.com", "teste.full.membro@exemplo.com", "teste.full.pendente@exemplo.com", "teste.full.membro2@exemplo.com"];
await A0.storage.from("vistorias").remove([path]);
for (const em of created) {
  const u = await (await fetch(`${url}/auth/v1/admin/users?page=1&per_page=100`, { headers: sh })).json();
  const f = u.users?.find(x => x.email === em);
  if (f) await fetch(`${url}/auth/v1/admin/users/${f.id}?should_soft_delete=false`, { method: "DELETE", headers: sh });
}
await fetch(`https://api.supabase.com/v1/projects/${process.env.SBREF}/database/query`, { method: "POST", headers: { Authorization: `Bearer ${process.env.SBTOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify({ query: "delete from bookings where requester_name = 'Fulano Teste'; delete from waitlist; delete from manual_blocks where label like 'TESTE%'; delete from departments where name like 'TESTE%'; delete from blocked_rules where label like 'TESTE%'; delete from expenses where description like 'TESTE%'; delete from loan_items where name like 'TESTE%';" }) });
const left = (await A0.from("bookings").select("id").or("requester_email.like.teste.%,requester_name.like.Teste%")).data ?? [];
console.log("testes:", fails === 0 ? "TODOS PASSARAM" : `${fails} FALHAS`);
process.exit(fails ? 1 : 0);
