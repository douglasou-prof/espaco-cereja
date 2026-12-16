"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Loader2, Printer } from "lucide-react";
import { Logo } from "@/components/Logo";
import { CHURCH_ADDRESS, CHURCH_NAME, APP_NAME } from "@/lib/constants";
import { LOAN_TERM_TEXT } from "@/lib/loans";
import { createClient } from "@/lib/supabase/client";
import type { Loan } from "@/lib/types";
import { formatDateBR, formatDateTimeBR } from "@/lib/utils";

export default function LoanReportPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [loan, setLoan] = useState<Loan | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase
      .from("loans")
      .select("*, loan_lines(*), profiles(full_name, phone, email)")
      .eq("id", id)
      .maybeSingle()
      .then(async ({ data }) => {
        const row = data as Loan | null;
        setLoan(row);
        if (row && row.photo_paths.length > 0) {
          const { data: signed } = await supabase.storage
            .from("emprestimos")
            .createSignedUrls(row.photo_paths, 3600);
          setPhotos((signed ?? []).map((item) => item.signedUrl).filter(Boolean) as string[]);
        }
        setLoading(false);
        if (!row) setError("Empréstimo não encontrado.");
      });
  }, [id]);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (!loan || error) {
    return <p className="card p-6 text-center text-sm text-slate-500">{error ?? "Empréstimo não encontrado."}</p>;
  }

  const member = loan.profiles?.full_name ?? "Membro";

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 no-print">
        <Link href="/admin/emprestimos" className="btn-secondary px-3 py-2 text-xs">
          <ArrowLeft className="h-4 w-4" /> Voltar
        </Link>
        <button type="button" className="btn-primary px-3 py-2 text-xs" onClick={() => window.print()}>
          <Printer className="h-4 w-4" /> Salvar como PDF / Imprimir
        </button>
      </div>
      <p className="text-xs text-slate-500 no-print">
        Ao imprimir, escolha “Salvar como PDF” para enviar à comissão da igreja.
      </p>

      <article className="card space-y-5 p-6 text-sm text-slate-800 print:shadow-none">
        <header className="flex items-start gap-4 border-b border-slate-200 pb-4">
          <div className="w-24 shrink-0">
            <Logo />
          </div>
          <div>
            <p className="text-base font-semibold">{CHURCH_NAME}</p>
            <p className="text-xs text-slate-600">{CHURCH_ADDRESS}</p>
            <h1 className="mt-2 text-lg font-semibold">Relatório de ocorrência – empréstimo de itens</h1>
            <p className="text-xs text-slate-500">
              {APP_NAME} · emitido em {formatDateTimeBR(new Date().toISOString())}
            </p>
          </div>
        </header>

        <section className="grid gap-3 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase text-slate-500">Quem pegou emprestado</p>
            <p>{member}</p>
            {loan.profiles?.phone && <p className="text-xs text-slate-600">Telefone: {loan.profiles.phone}</p>}
            {loan.profiles?.email && <p className="text-xs text-slate-600">E-mail: {loan.profiles.email}</p>}
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-slate-500">Período</p>
            <p>Retirada: {formatDateBR(loan.pickup_date)}</p>
            <p>Entrega combinada: {formatDateBR(loan.return_date)}</p>
            {loan.picked_up_at && <p className="text-xs text-slate-600">Retirado em {formatDateTimeBR(loan.picked_up_at)}</p>}
            {loan.returned_at && <p className="text-xs text-slate-600">Devolvido em {formatDateTimeBR(loan.returned_at)}</p>}
          </div>
        </section>

        <section>
          <p className="text-xs font-semibold uppercase text-slate-500">Evento</p>
          <p>{loan.event_name ?? "-"}</p>
          {loan.ministry && <p className="text-xs text-slate-600">Ministério: {loan.ministry}</p>}
        </section>

        <section>
          <p className="text-xs font-semibold uppercase text-slate-500">Itens</p>
          <table className="mt-1 w-full text-left">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-1">Item</th>
                <th className="py-1 text-right">Quantidade</th>
              </tr>
            </thead>
            <tbody>
              {(loan.loan_lines ?? []).map((line) => (
                <tr key={line.id} className="border-b border-slate-100">
                  <td className="py-1">{line.item_name}</td>
                  <td className="py-1 text-right">{line.quantity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section>
          <p className="text-xs font-semibold uppercase text-slate-500">O que aconteceu</p>
          <p className="mt-1">
            Na entrega, o membro informou:{" "}
            <strong>
              {loan.return_condition === "damaged" ? "houve avaria em algum item." : "todos os itens em perfeito estado."}
            </strong>
          </p>
          {loan.damage_notes && (
            <p className="mt-1 rounded-lg bg-slate-50 p-3">Relato do membro: {loan.damage_notes}</p>
          )}
          {loan.admin_return_notes && (
            <p className="mt-2 rounded-lg bg-slate-50 p-3">
              Avaliação da administração: a entrega não foi aceita. {loan.admin_return_notes}
            </p>
          )}
          {loan.term_accepted_at && (
            <p className="mt-2 text-xs text-slate-600">
              Termo de responsabilidade aceito em {formatDateTimeBR(loan.term_accepted_at)}.
            </p>
          )}
        </section>

        {photos.length > 0 && (
          <section className="break-inside-avoid">
            <p className="text-xs font-semibold uppercase text-slate-500">Fotos da retirada</p>
            <div className="mt-2 grid grid-cols-2 gap-3">
              {photos.map((url) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={url} src={url} alt="Foto da retirada" className="w-full rounded-lg border border-slate-200" />
              ))}
            </div>
          </section>
        )}

        <section className="break-inside-avoid rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
          <p className="font-semibold text-slate-700">Termo aceito na retirada</p>
          {LOAN_TERM_TEXT}
        </section>

        <section className="grid grid-cols-3 gap-6 pt-8 text-center text-xs text-slate-600">
          <div>
            <div className="border-t border-slate-400 pt-1">Administração</div>
          </div>
          <div>
            <div className="border-t border-slate-400 pt-1">{member}</div>
          </div>
          <div>
            <div className="border-t border-slate-400 pt-1">Comissão da igreja</div>
          </div>
        </section>
      </article>
    </div>
  );
}
