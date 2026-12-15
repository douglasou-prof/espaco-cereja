-- ============================================================
-- Espaço CEREJA - Migration 0006: limpeza automática via pg_cron
-- ============================================================

do $$
begin
  begin
    create extension if not exists pg_cron;
  exception when others then
    raise notice 'pg_cron indisponível neste projeto: %', sqlerrm;
  end;

  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'espaco-cereja-retencao') then
      perform cron.unschedule('espaco-cereja-retencao');
    end if;

    perform cron.schedule(
      'espaco-cereja-retencao',
      '0 6 * * *',
      'select public.enforce_retention();'
    );

    raise notice 'Limpeza diária de dados antigos agendada (06:00 UTC).';
  end if;
end $$;
