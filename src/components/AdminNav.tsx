"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, CalendarCheck, LayoutDashboard, Package, Receipt, Settings, Sun, Users } from "lucide-react";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/admin", label: "Visão geral", icon: LayoutDashboard },
  { href: "/admin/hoje", label: "Hoje", icon: Sun },
  { href: "/admin/reservas", label: "Reservas", icon: CalendarCheck },
  { href: "/admin/usuarios", label: "Usuários", icon: Users },
  { href: "/admin/relatorios", label: "Relatórios", icon: BarChart3 },
  { href: "/admin/gastos", label: "Gastos", icon: Receipt },
  { href: "/admin/emprestimos", label: "Empréstimos", icon: Package },
  { href: "/admin/configuracoes", label: "Ajustes", icon: Settings },
];

export function AdminNav() {
  const pathname = usePathname();

  return (
    <div className="-mx-4 overflow-x-auto border-b border-slate-200 bg-white px-4 md:mx-0 md:rounded-2xl md:border md:shadow-card">
      <nav className="flex min-w-max gap-1 py-1.5">
        {ITEMS.map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition",
                active ? "bg-brand-900 text-white" : "text-slate-600 hover:bg-slate-100",
              )}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
