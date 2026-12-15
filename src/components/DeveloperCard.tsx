import { APP_NAME, APP_VERSION, CHURCH_ADDRESS, CHURCH_NAME, DEVELOPER, DEVELOPER_TEXT } from "@/lib/constants";

/** Dados completos de quem desenvolveu o sistema e informações da igreja. */
export function DeveloperCard() {
  return (
    <div className="card space-y-3 p-5 text-sm text-slate-700">
      <div>
        <h2 className="text-base font-semibold text-brand-900">Sobre o desenvolvedor</h2>
        <p className="mt-1 font-semibold text-slate-900">{DEVELOPER.name}</p>
        <p className="text-slate-600">{DEVELOPER.role}</p>
        <p>
          E-mail de contato:{" "}
          <a
            href={`mailto:${DEVELOPER.email}`}
            className="font-medium text-brand-700 underline-offset-2 hover:underline"
          >
            {DEVELOPER.email}
          </a>
        </p>
      </div>

      <p className="leading-relaxed">{DEVELOPER_TEXT}</p>

      <div className="rounded-xl bg-slate-50 p-3">
        <p className="text-xs font-semibold text-slate-500">Igreja</p>
        <p>{CHURCH_NAME}</p>
        <p className="text-slate-600">{CHURCH_ADDRESS}</p>
      </div>

      <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
        <p>
          Sistema: {APP_NAME} — Reservas · versão{" "}
          <span className="font-semibold text-slate-800">{APP_VERSION}</span>
        </p>
        <p>Os direitos do sistema foram cedidos à {CHURCH_NAME}.</p>
      </div>
    </div>
  );
}
