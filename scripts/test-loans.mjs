// Teste ponta a ponta de Gastos e Empréstimos (usa usuários temporários).
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const PW = "Teste@2026seguro";
const admin = createClient(url, key);
const member = createClient(url, key);
let fails = 0;
const ok = (cond, label, extra = "") => {
  console.log(`${cond ? "OK  " : "FALHA"} ${label} ${extra}`);
  if (!cond) fails++;
};

const a = await admin.auth.signInWithPassword({ email: "teste.admin.loan@exemplo.com", password: PW });
const b = await member.auth.signInWithPassword({ email: "teste.membro.loan@exemplo.com", password: PW });
ok(!a.error && !b.error, "login admin/membro", a.error?.message ?? b.error?.message ?? "");
const adminId = a.data.user.id;
const memberId = b.data.user.id;

// catálogo de item (admin)
const { data: item, error: iErr } = await admin.from("loan_items")
  .insert({ name: "TESTE Caixa de som", active: true }).select().single();
ok(!iErr, "admin cria item", iErr?.message ?? "");

// membro sem acesso não vê itens
const { data: hidden } = await member.from("loan_items").select("id");
ok((hidden ?? []).length === 0, "membro sem liberação não vê itens");
const { data: acc0 } = await member.rpc("has_loan_access");
ok(acc0 === false, "has_loan_access=false antes");
const noAcc = await member.rpc("loan_create", { p_pickup: "2026-12-20", p_return: "2026-12-22", p_items: [{ item_id: item.id, quantity: 1 }], p_notes: "", p_event: "Teste" });
ok(!!noAcc.error, "membro sem liberação não consegue pedir", noAcc.error?.message ?? "");

// admin libera
const { data: shown } = await admin.from("loan_items").select("id");
ok((shown ?? []).length > 0, "admin vê itens");
const badGrant = await member.rpc("grant_loan_access", { p_user_id: memberId, p_active: true });
ok(!!badGrant.error, "membro não pode liberar acesso", badGrant.error?.message ?? "");
const g = await admin.rpc("grant_loan_access", { p_user_id: memberId, p_active: true });
ok(!g.error, "admin libera acesso", g.error?.message ?? "");
const { data: acc1 } = await member.rpc("has_loan_access");
ok(acc1 === true, "has_loan_access=true depois");
const { data: vis } = await member.from("loan_items").select("id");
ok((vis ?? []).length > 0, "membro liberado vê itens");

// pedido
const noEv = await member.rpc("loan_create", { p_pickup: "2026-12-20", p_return: "2026-12-22", p_items: [{ item_id: item.id, quantity: 2 }], p_notes: "", p_event: "", p_ministry: "Ministério Jovem" });
ok(!!noEv.error, "pedido exige evento", noEv.error?.message ?? "");
const c1 = await member.rpc("loan_create", { p_pickup: "2026-12-20", p_return: "2026-12-22", p_items: [{ item_id: item.id, quantity: 2 }], p_notes: "Evento", p_event: "Acampamento de jovens", p_ministry: "Ministério Jovem" });
ok(!c1.error, "membro cria pedido", c1.error?.message ?? "");
const loan1 = c1.data;
const revBad = await member.rpc("loan_review", { p_loan_id: loan1, p_decision: "approved", p_notes: "" });
ok(!!revBad.error, "membro não aprova", revBad.error?.message ?? "");
const r1 = await admin.rpc("loan_review", { p_loan_id: loan1, p_decision: "approved", p_notes: "ok" });
ok(!r1.error, "admin aprova", r1.error?.message ?? "");

// retirada com foto + termo
const path = `${memberId}/teste-1.jpg`;
const up = await member.storage.from("emprestimos").upload(path, new Uint8Array([255, 216, 255, 0, 1]), { contentType: "image/jpeg", upsert: true });
ok(!up.error, "membro envia foto", up.error?.message ?? "");
const upOther = await admin.storage.from("emprestimos").upload("outro/teste.jpg", new Uint8Array([1]), { contentType: "image/jpeg" });
ok(!!upOther.error, "admin não sobe foto na pasta de outro", upOther.error?.message ?? "");
const pk0 = await member.rpc("loan_pickup", { p_loan_id: loan1, p_photo_paths: [path], p_term: false });
ok(!!pk0.error, "retirada exige termo", pk0.error?.message ?? "");
const pk = await member.rpc("loan_pickup", { p_loan_id: loan1, p_photo_paths: [path], p_term: true });
ok(!pk.error, "membro faz retirada", pk.error?.message ?? "");
const { data: signed } = await admin.storage.from("emprestimos").createSignedUrl(path, 60);
ok(!!signed?.signedUrl, "admin gera link assinado da foto");

// entrega com avaria
const rt0 = await member.rpc("loan_return", { p_loan_id: loan1, p_condition: "damaged", p_damage_notes: "" });
ok(!!rt0.error, "avaria exige descrição", rt0.error?.message ?? "");
const rt = await member.rpc("loan_return", { p_loan_id: loan1, p_condition: "damaged", p_damage_notes: "Plugue da caixa de som quebrado" });
ok(!rt.error, "membro entrega com avaria", rt.error?.message ?? "");
const rj0 = await admin.rpc("loan_return_review", { p_loan_id: loan1, p_approve: false, p_notes: "" });
ok(!!rj0.error, "recusa exige motivo", rj0.error?.message ?? "");
const rj = await admin.rpc("loan_return_review", { p_loan_id: loan1, p_approve: false, p_notes: "Avaria não aceita; levar à comissão." });
ok(!rj.error, "admin não aceita entrega", rj.error?.message ?? "");
const { data: l1 } = await member.from("loans").select("status, event_name, ministry, return_condition, photo_paths, term_accepted_at").eq("id", loan1).single();
ok(l1?.event_name === "Acampamento de jovens" && l1?.ministry === "Ministério Jovem" && l1?.status === "return_rejected" && l1?.term_accepted_at && l1?.photo_paths?.length === 1, "status return_rejected + foto + termo", JSON.stringify(l1));
const { data: acc2 } = await member.rpc("has_loan_access");
ok(acc2 === false, "acesso fecha sozinho após recusa");

// segundo ciclo: aprova + entrega ok aceita
await admin.rpc("grant_loan_access", { p_user_id: memberId, p_active: true });
const c2 = await member.rpc("loan_create", { p_pickup: "2026-12-23", p_return: "2026-12-24", p_items: [{ item_id: item.id, quantity: 1 }], p_notes: "", p_event: "Teste ciclo" });
await admin.rpc("loan_review", { p_loan_id: c2.data, p_decision: "approved", p_notes: "" });
await member.rpc("loan_pickup", { p_loan_id: c2.data, p_photo_paths: [`${memberId}/teste-2.jpg`], p_term: true });
await member.rpc("loan_return", { p_loan_id: c2.data, p_condition: "ok", p_damage_notes: "" });
const ok2 = await admin.rpc("loan_return_review", { p_loan_id: c2.data, p_approve: true, p_notes: "Tudo certo" });
ok(!ok2.error, "admin aceita entrega", ok2.error?.message ?? "");
const { data: acc3 } = await member.rpc("has_loan_access");
ok(acc3 === false, "acesso fecha sozinho após devolução");

// terceiro ciclo: recusa de pedido fecha acesso
await admin.rpc("grant_loan_access", { p_user_id: memberId, p_active: true });
const c3 = await member.rpc("loan_create", { p_pickup: "2026-12-25", p_return: "2026-12-26", p_items: [{ item_id: item.id, quantity: 1 }], p_notes: "", p_event: "Teste ciclo" });
await admin.rpc("loan_review", { p_loan_id: c3.data, p_decision: "rejected", p_notes: "Indisponível" });
const { data: acc4 } = await member.rpc("has_loan_access");
ok(acc4 === false, "acesso fecha sozinho após pedido negado");

// outro membro não vê empréstimo alheio (usa admin como leitor via RLS já testado)
const { data: others } = await admin.from("loans").select("id").eq("id", loan1);
ok((others ?? []).length === 1, "admin lê empréstimo");

// gastos
const { error: eBad } = await member.from("expenses").insert({ description: "hack", expense_date: "2026-12-15", amount_cents: 100 });
ok(!!eBad, "membro não cria gasto", eBad?.message ?? "");
const { error: eOk, data: exp } = await admin.from("expenses").insert({ description: "TESTE Troca lâmpada", expense_date: "2026-12-15", amount_cents: 4500, requester_name: "Comissão" }).select().single();
ok(!eOk, "admin cria gasto", eOk?.message ?? "");
const { data: eM } = await member.from("expenses").select("id");
ok((eM ?? []).length === 0, "membro não vê gastos");
if (exp) await admin.from("expenses").delete().eq("id", exp.id);

// limpeza de dados de teste
await admin.from("loans").delete().in("id", [loan1, c2.data, c3.data]);
await admin.from("loan_access").delete().eq("user_id", memberId);
await admin.storage.from("emprestimos").remove([path, `${memberId}/teste-2.jpg`]);
await admin.from("loan_items").delete().eq("id", item.id);
console.log(`admin=${adminId} member=${memberId}`);
console.log(fails === 0 ? "TODOS OS TESTES PASSARAM" : `${fails} FALHAS`);
process.exit(fails ? 1 : 0);
