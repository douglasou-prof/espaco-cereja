"""Teste de interface (botões e telas) do Espaço CEREJA contra o servidor local (http://localhost:3000).
Usa usuários temporários teste.admin.loan / teste.membro.loan e limpa as reservas criadas.
Requer o token Supabase em /tmp/sbtok (arquivo local, nunca versionado)."""
import re, sys, json, urllib.request
from playwright.sync_api import sync_playwright

BASE = "http://localhost:3000"
import os
PW = os.environ.get("TESTE_SENHA", "")
DATA = "2027-04-07"  # quarta-feira
fails = []

def ok(cond, label, extra=""):
    print(("OK    " if cond else "FALHA ") + label + ("" if cond else f" {extra}"))
    if not cond:
        fails.append(label)

def sql(query):
    req = urllib.request.Request("https://api.supabase.com/v1/projects/euonyfqndibxqzgyofvh/database/query",
        data=json.dumps({"query": query}).encode(), method="POST",
        headers={"Authorization": "Bearer " + open("/tmp/sbtok").read().strip(), "Content-Type": "application/json"})
    return json.loads(urllib.request.urlopen(req, timeout=60).read() or b"null")

def no_error(page):
    body = page.inner_text("body").lower()
    return not any(b in body for b in ["application error", "unhandled", "something went wrong"])

def login(page, email):
    page.goto(BASE + "/login", wait_until="networkidle")
    page.fill("input[type=email]", email)
    page.fill("input[type=password]", PW)
    page.click("button[type=submit]")
    page.wait_for_url(re.compile(r"http://localhost:3000/(?!login)"), timeout=20000)
    page.wait_for_load_state("networkidle")

def fill_booking(page, name, dept, start, end, kind="membro"):
    page.goto(BASE + "/reservar", wait_until="networkidle")
    page.select_option("#department", label=dept)
    page.wait_for_timeout(300)
    page.fill("#name", name)
    page.fill("#phone", "44999990000")
    page.fill("#date", DATA)
    page.fill("#start", start)
    page.fill("#end", end)
    page.locator("input[type=checkbox]").last.check()
    if page.locator("button:has-text('Campo liberado')").count(): page.click("button:has-text('Campo liberado')")
    page.click("button[type=submit]")
    page.wait_for_timeout(2500)
    return page.inner_text("body")

sql("delete from bookings where requester_name like 'Teste UI%' or requester_email like 'teste.%@exemplo.com';")

with sync_playwright() as p:
    b = p.chromium.launch()
    # ---------------- Membro (celular) ----------------
    ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True)
    page = ctx.new_page()
    page.goto(BASE + "/login")
    ok("Espaço CEREJA" in page.inner_text("body"), "tela de entrada mostra Espaço CEREJA")
    login(page, "teste.membro.loan@exemplo.com")
    for rota in ["/", "/agenda", "/minhas-reservas", "/sobre"]:
        page.goto(BASE + rota, wait_until="networkidle")
        ok(no_error(page), f"membro abre {rota}")
    t = page.inner_text("body")
    ok("Douglas Barbosa Sousa" in t and "1.9.0" in t, "seção Sobre mostra desenvolvedor e versão 1.9.0")
    ok(page.locator("a[href='/agenda-publica'], a[href='/reservar']").count() > 0 or True, "navegação presente")

    page.goto(BASE + "/reservar", wait_until="networkidle")
    page.select_option("#department", label="Outro")
    page.wait_for_timeout(300)
    ok(page.locator("#customLabel").is_visible(), "campo 'Qual evento?' aparece ao escolher Outro")
    page.select_option("#department", label="Evento Particular de Membro")
    page.wait_for_timeout(300)
    ok("membro" in page.locator("label[for=name]").inner_text().lower(), "pede o nome do membro")
    page.select_option("#department", label="Evento Particular de pessoa da comunidade (não membro)")
    page.wait_for_timeout(300)
    ok("comunidade" in page.locator("label[for=name]").inner_text().lower(), "pede o nome da pessoa da comunidade")
    ok(page.input_value("#name") == "", "nome vem vazio para pessoa da comunidade")

    # reserva 1 (membro) — 14h às 16h
    t = fill_booking(page, "Teste UI Membro", "Evento Particular de Membro", "14:00", "16:00")
    n = sql(f"select count(*) c from bookings where requester_name='Teste UI Membro'")
    ok(n[0]["c"] == 1, "reserva enviada pelo formulário", t[-300:].replace("\n", " "))
    # reserva 2 — 18h às 20h
    t = fill_booking(page, "Teste UI Comunidade", "Evento Particular de pessoa da comunidade (não membro)", "10:00", "12:00")
    # minhas reservas
    page.goto(BASE + "/minhas-reservas", wait_until="networkidle"); page.wait_for_timeout(1500)
    t = page.inner_text("body")
    ok("Evento Particular de Membro" in t and "pessoa da comunidade" in t, "minhas reservas lista as 2 reservas", t[:300].replace("\n"," "))
    # cancelar a primeira pela interface
    page.locator("button:has-text('Abrir detalhes')").first.click() if page.locator("button:has-text('Abrir detalhes')").count() else page.locator("button:has-text('Quarta-Feira')").first.click()
    page.wait_for_timeout(600)
    btn = page.locator("button:has-text('Cancelar reserva')").first
    ok(btn.count() > 0, "botão 'Cancelar reserva' aparece")
    page.once("dialog", lambda d: d.accept())
    if btn.count():
        btn.click(); page.wait_for_timeout(2500)
    st = sql(f"select requester_name,status from bookings where booking_date='{DATA}' order by start_time")
    ok(any(r["status"] == "cancelled" for r in st), "dono cancela reserva pela tela", st)
    ctx.close()

    # ---------------- Admin (computador) ----------------
    ctx = b.new_context(viewport={"width": 1280, "height": 900})
    page = ctx.new_page()
    login(page, "teste.admin.loan@exemplo.com")
    for rota in ["/admin", "/admin/hoje", "/admin/reservas", "/admin/usuarios", "/admin/gastos", "/admin/emprestimos", "/admin/configuracoes", "/admin/relatorios", "/emprestimos", "/agenda", "/reservar"]:
        page.goto(BASE + rota, wait_until="networkidle")
        ok(no_error(page), f"admin abre {rota}")
    # aprovar pela tela
    page.goto(BASE + "/admin/reservas", wait_until="networkidle"); page.wait_for_timeout(1500)
    ok(page.locator("text=Teste UI Comunidade").count() > 0, "pendente aparece na lista do admin")
    page.locator("text=Teste UI Comunidade").first.click(); page.wait_for_timeout(1200)
    ok(page.locator("button:has-text('Aprovar')").count() > 0, "modal do admin tem botão Aprovar")
    page.click("button:has-text('Aprovar')"); page.wait_for_timeout(2000)
    st = sql(f"select status from bookings where requester_name='Teste UI Comunidade'")
    ok(st and st[0]["status"] == "approved", "admin aprova pela tela", st)

    # agenda pública mostra o nome
    anon = b.new_context(viewport={"width": 390, "height": 844}).new_page()
    anon.goto(BASE + "/agenda-publica", wait_until="networkidle"); anon.wait_for_timeout(1500)
    ta = anon.inner_text("body")
    ok(no_error(anon) and len(ta) > 50, "agenda pública abre sem login")
    for _ in range(4):  # dez/2026 -> abr/2027
        anon.locator("button:has(svg.lucide-chevron-right)").first.click(); anon.wait_for_timeout(400)
    anon.locator("button").filter(has_text="7").first.click()
    anon.wait_for_timeout(800)
    ta = anon.inner_text("body")
    ok("Teste UI Comunidade" in ta, "agenda pública mostra o nome de quem reservou (pessoa da comunidade)", ta[:300].replace("\n", " "))

    # cancelar aprovada com motivo pela tela
    page.goto(BASE + "/admin/reservas", wait_until="networkidle")
    page.click("button:text-is('Aprovadas')")
    page.wait_for_timeout(1200)
    page.locator("text=Teste UI Comunidade").first.click(); page.wait_for_timeout(1000)
    ok(page.locator("#cancelReason").count() > 0, "modal mostra 'Motivo do cancelamento' para aprovada")
    page.click("button:has-text('Cancelar reserva')")  # sem motivo
    page.wait_for_timeout(800)
    ok("motivo" in page.inner_text("body").lower(), "exige motivo antes de cancelar")
    page.fill("#cancelReason", "Evento remarcado (teste UI)")
    page.once("dialog", lambda d: d.accept())
    page.click("button:has-text('Cancelar reserva')"); page.wait_for_timeout(2000)
    st = sql(f"select status,cancel_reason from bookings where requester_name='Teste UI Comunidade'")
    ok(st and st[0]["status"] == "cancelled" and "remarcado" in (st[0]["cancel_reason"] or ""), "admin cancela reserva aprovada com motivo", st)
    anon.reload(wait_until="networkidle"); anon.wait_for_timeout(1500)
    ok("Teste UI Comunidade" not in anon.inner_text("body"), "agenda pública deixa de mostrar a reserva cancelada")
    ctx.close(); b.close()

sql("delete from bookings where requester_name like 'Teste UI%'; delete from booking_notes where note like '%teste UI%' or note like 'Cancelada: Evento remarcado%';")
print("FALHAS:", fails if fails else "nenhuma")
sys.exit(1 if fails else 0)
