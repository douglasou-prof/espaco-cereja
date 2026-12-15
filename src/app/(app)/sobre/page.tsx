import { APP_NAME, APP_VERSION, CHURCH_ADDRESS, CHURCH_NAME, DEVELOPER, DEVELOPER_TEXT } from "@/lib/constants";

export const metadata = { title: "Sobre o sistema | Espaço CEREJA" };

export default function SobrePage() {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Sobre o sistema</h1>
        <p className="text-sm text-slate-500">{APP_NAME} · versão {APP_VERSION}</p>
      </div>

      <section className="card space-y-3 p-5 text-sm text-slate-700">
        <h2 className="text-base font-semibold text-brand-900">Desenvolvedor</h2>
        <p>
          <strong>{DEVELOPER.name}</strong>
        </p>
        <p className="text-slate-600">{DEVELOPER.role}</p>
        <p>
          E-mail de contato:{" "}
          <a href={`mailto:${DEVELOPER.email}`} className="font-medium text-brand-700 underline-offset-2 hover:underline">
            {DEVELOPER.email}
          </a>
        </p>
        <p className="leading-relaxed">{DEVELOPER_TEXT}</p>
      </section>

      <section className="card space-y-2 p-5 text-sm text-slate-700">
        <h2 className="text-base font-semibold text-brand-900">Igreja</h2>
        <p>{CHURCH_NAME}</p>
        <p className="text-slate-600">{CHURCH_ADDRESS}</p>
      </section>

      <section className="card space-y-2 p-5 text-sm text-slate-700">
        <h2 className="text-base font-semibold text-brand-900">Versão do sistema</h2>
        <dl className="grid grid-cols-2 gap-y-1 text-sm">
          <dt className="text-slate-500">Versão</dt>
          <dd className="font-medium">{APP_VERSION}</dd>
          <dt className="text-slate-500">Aplicativo</dt>
          <dd>{APP_NAME} — Reservas</dd>
        </dl>
        <p className="text-xs text-slate-500">
          Os direitos do sistema foram cedidos à {CHURCH_NAME}.
        </p>
      </section>
    </div>
  );
}
