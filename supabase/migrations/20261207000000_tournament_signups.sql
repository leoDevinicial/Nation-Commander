-- Torneio diário (07/12): inscrições na partida marcada para as 20h de Washington (`server/tournament.ts`).
-- `day` é a data do torneio no fuso de Washington; `user_id` é texto porque convidados também se inscrevem.
-- Sem políticas de RLS: só o servidor grava e lê.
create table public.tournament_signups (
  day date not null,
  user_id text not null,
  display_name text not null check (char_length(display_name) <= 64),
  created_at timestamptz not null default now(),
  primary key (day, user_id)
);
alter table public.tournament_signups enable row level security;
create index tournament_signups_day_created_idx on public.tournament_signups (day, created_at);
comment on table public.tournament_signups is 'Inscrições no torneio diário (20h de Washington). Só o servidor acessa.';
