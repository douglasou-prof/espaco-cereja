import { DeveloperCard } from "@/components/DeveloperCard";
import { SupportButton } from "@/components/SupportButton";
import { APP_NAME, APP_VERSION, CHURCH_ADDRESS, CHURCH_NAME } from "@/lib/constants";

export const metadata = { title: "Sobre o sistema | Espaço CEREJA" };

export default function SobrePage() {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Sobre o sistema</h1>
        <p className="text-sm text-slate-500">
          {APP_NAME} · versão {APP_VERSION}
        </p>
      </div>

      <DeveloperCard />

      <div className="card space-y-2 p-5 text-sm text-slate-700">
        <h2 className="text-base font-semibold text-brand-900">Problema no sistema?</h2>
        <p className="text-slate-600">
          Abra uma conversa no WhatsApp com a mensagem já preenchida com a versão do sistema e o
          aparelho que você está usando. Assim fica mais fácil resolver.
        </p>
        <SupportButton />
      </div>

      <div className="card space-y-1 p-5 text-sm text-slate-700">
        <h2 className="text-base font-semibold text-brand-900">Contato da igreja</h2>
        <p>{CHURCH_NAME}</p>
        <p className="text-slate-600">{CHURCH_ADDRESS}</p>
      </div>
    </div>
  );
}
