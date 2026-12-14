-- 16/12: relatório de FPS da partida (client_diag tipo 'perf'; ver docs/QUEDAS_E_RECONEXAO.md, seção "FPS e quedas").
alter table public.client_diagnostics drop constraint if exists client_diagnostics_kind_check;
alter table public.client_diagnostics add constraint client_diagnostics_kind_check
  check (kind = any (array['abrupt_end', 'context_lost', 'context_restored', 'context_failed', 'error', 'safe_mode', 'perf']));
