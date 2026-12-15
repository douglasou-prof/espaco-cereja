"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Info } from "lucide-react";
import { APP_NAME, APP_VERSION, CHURCH_NAME, DEVELOPER } from "@/lib/constants";

const PUBLIC_PAGES = ["/login", "/cadastro", "/recuperar", "/redefinir-senha", "/aguardando"];

/** Rodapé de todas as telas: quem desenvolveu e a versão do sistema. */
export function AppFooter() {
  const pathname = usePathname();
  const isPublic = PUBLIC_PAGES.includes(pathname);

  return (
    <footer
      className={
        isPublic
          ? "border-t border-slate-200 bg-white px-4 py-3 text-center text-[11px] leading-relaxed text-slate-500"
          : "mx-auto w-full max-w-6xl px-4 pb-24 pt-6 text-center text-[11px] leading-relaxed text-slate-500 md:pb-8"
      }
    >
      <p>
        Desenvolvido por <span className="font-semibold text-slate-700">{DEVELOPER.name}</span> ·{" "}
        {APP_NAME} · versão <span className="font-semibold text-slate-700">{APP_VERSION}</span>
      </p>
      <p className="text-slate-400">Direitos cedidos à {CHURCH_NAME}</p>
      {!isPublic && (
        <Link
          href="/sobre"
          className="mt-1 inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline"
        >
          <Info className="h-3.5 w-3.5" /> Sobre o desenvolvedor e o sistema
        </Link>
      )}
    </footer>
  );
}
