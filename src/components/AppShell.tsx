"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  CalendarDays,
  CalendarPlus,
  Download,
  LayoutDashboard,
  ListChecks,
  Globe,
  Info,
  LifeBuoy,
  LogOut,
  Package,
  Share,
  Smartphone,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { supportLink } from "@/lib/support";
import { AdminPendingAlert } from "./AdminPendingAlert";
import { AppBanner } from "./AppBanner";
import type { Profile } from "@/lib/types";
import { ProfileProvider } from "./profile-context";
import { Logo } from "./Logo";
import { ServiceWorkerRegister } from "./ServiceWorkerRegister";

const NAV = [
  { href: "/agenda", label: "Agenda", icon: CalendarDays },
  { href: "/reservar", label: "Reservar", icon: CalendarPlus },
  { href: "/minhas-reservas", label: "Minhas", icon: ListChecks },
];

type InstallPromptEvent = Event & { prompt: () => Promise<void> };

export function AppShell({ profile, children }: { profile: Profile; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [showIosTip, setShowIosTip] = useState(false);
  const [supportWhats, setSupportWhats] = useState<string | null>(null);
  const [loanAccess, setLoanAccess] = useState(false);

  const isAdmin = profile.role === "admin";

  useEffect(() => {
    const handler = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const supabase = createClient();
    supabase
      .rpc("app_public_info")
      .then(({ data }) => setSupportWhats((data as { support_whatsapp: string | null } | null)?.support_whatsapp ?? null));
    supabase
      .rpc("has_loan_access")
      .then(({ data }) => setLoanAccess(Boolean(data)));
  }, []);

  const items = isAdmin ? [...NAV, { href: "/admin", label: "Painel", icon: LayoutDashboard }] : NAV;

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  async function handleInstall() {
    if (installEvent) {
      await installEvent.prompt();
      setInstallEvent(null);
      return;
    }
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (isIos) setShowIosTip(true);
    else setShowIosTip(true);
  }

  const initials = (profile.full_name || profile.email || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return (
    <ProfileProvider value={profile}>
      <ServiceWorkerRegister />
      <div className="flex flex-1 flex-col bg-slate-50 pb-24 md:pb-10">
        <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/90 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5">
            <Link href="/agenda" className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white p-1 ring-1 ring-slate-200">
                <Logo className="max-h-8" />
              </span>
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-[13px] font-semibold text-brand-900">
                  Espaço CEREJA
                </span>
                <span className="block truncate text-[11px] text-slate-500">
                  Reservas da igreja
                </span>
              </span>
            </Link>

            <nav className="ml-6 hidden items-center gap-1 md:flex">
              {items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "rounded-lg px-3 py-2 text-sm font-medium transition",
                      active ? "bg-brand-50 text-brand-900" : "text-slate-600 hover:bg-slate-100",
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={handleInstall}
                className="hidden items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 sm:flex"
              >
                <Smartphone className="h-4 w-4" /> Instalar app
              </button>
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-900 text-sm font-semibold text-white"
                aria-label="Conta"
              >
                {initials || "?"}
              </button>
            </div>
          </div>

          {menuOpen && (
            <div className="absolute right-3 top-14 w-64 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
              <div className="px-3 py-2">
                <p className="truncate text-sm font-semibold text-slate-800">{profile.full_name}</p>
                <p className="truncate text-xs text-slate-500">{profile.email}</p>
                <p className="mt-1 text-[11px] font-medium uppercase tracking-wide text-brand-700">
                  {isAdmin ? "Administrador" : "Membro"}
                </p>
              </div>
              <button
                type="button"
                onClick={handleInstall}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 sm:hidden"
              >
                <Download className="h-4 w-4" /> Instalar no celular
              </button>
              {(loanAccess || isAdmin) && (
                <Link
                  href={isAdmin ? "/admin/emprestimos" : "/emprestimos"}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                >
                  <Package className="h-4 w-4" /> Empréstimos
                </Link>
              )}
              <Link
                href="/agenda-publica"
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
              >
                <Globe className="h-4 w-4" /> Agenda pública
              </Link>
              <a
                href={supportLink(supportWhats, pathname, profile.full_name)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
              >
                <LifeBuoy className="h-4 w-4" /> Fale com o suporte
              </a>
              <Link
                href="/sobre"
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
              >
                <Info className="h-4 w-4" /> Sobre o sistema
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-cherry-600 hover:bg-cherry-50"
              >
                <LogOut className="h-4 w-4" /> Sair
              </button>
            </div>
          )}
        </header>

        <AppBanner />

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5">{children}</main>

        {isAdmin && <AdminPendingAlert />}

        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
          <div className="mx-auto grid max-w-md grid-cols-4">
            {items.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium",
                    active ? "text-brand-900" : "text-slate-500",
                  )}
                >
                  <Icon className={cn("h-5 w-5", active && "text-brand-700")} />
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>

        {showIosTip && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 md:items-center">
            <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-base font-semibold">Instalar o aplicativo</h2>
                <button type="button" onClick={() => setShowIosTip(false)} aria-label="Fechar">
                  <X className="h-5 w-5 text-slate-400" />
                </button>
              </div>
              <p className="text-sm text-slate-600">
                No iPhone, abra este site no Safari, toque no botão Compartilhar{" "}
                <Share className="inline h-4 w-4" /> e escolha{" "}
                <strong>Adicionar à Tela de Início</strong>.
              </p>
              <p className="mt-2 text-sm text-slate-600">
                No Android, abra o menu do Chrome e escolha{" "}
                <strong>Instalar aplicativo</strong> ou <strong>Adicionar à tela inicial</strong>.
              </p>
              <button type="button" className="btn-primary mt-4 w-full" onClick={() => setShowIosTip(false)}>
                Entendi
              </button>
            </div>
          </div>
        )}
      </div>
    </ProfileProvider>
  );
}
