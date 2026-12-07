import { useEffect, useState } from 'react';
import { CalendarPlus, Check, Clock, LogIn, Swords, Trophy, Users } from 'lucide-react';
import { dayLabel, TOURNAMENT, type TournamentInfo } from '../../../shared/tournament.ts';
import { preferredCountry } from '../../app/session.ts';
import { t } from '../../i18n/index.ts';
import { gameClient } from '../../net/client.ts';
import { ensureRemote, isLocal } from '../../net/localMode.ts';
import { useAppStore } from '../../state/useAppStore.ts';
import { useTournamentStore } from '../../state/useTournamentStore.ts';
import { autoFullscreen } from './FullscreenButton.tsx';
import { Frame } from './Frame.tsx';

/**
 * Torneio diário (07/12, `docs/TORNEIO_DIARIO.md`): uma partida marcada todo dia às 20h de Washington, para juntar os
 * comandantes num horário só enquanto o jogo tem poucos jogadores. No menu: horário no relógio do jogador, contagem
 * regressiva, inscritos, inscrição com um clique, "Entrar na sala" quando ela abre (15 min antes) e o lembrete na agenda.
 */

const clock = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

/** "Hoje", "Amanhã" ou a data, no relógio do jogador. */
function whenLabel(ms: number, now: number): string {
  const d = new Date(ms);
  const today = new Date(now);
  const tomorrow = new Date(now + 24 * 3600_000);
  const same = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (same(d, today)) return 'Hoje';
  if (same(d, tomorrow)) return 'Amanhã';
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function countdown(ms: number): string {
  if (ms <= 0) return 'Começando';
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `Começa em ${h} h ${m} min`;
  if (m > 0) return `Começa em ${m} min ${s % 60} s`;
  return `Começa em ${s} s`;
}

/** Lembrete diário para a agenda (.ics), às 20h de Washington com o horário de verão de lá. */
function downloadIcs(info: TournamentInfo): void {
  const ymd = info.day.replaceAll('-', '');
  const url = location.origin;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Nations Commander//Torneio diario//PT',
    'CALSCALE:GREGORIAN',
    'BEGIN:VTIMEZONE',
    'TZID:America/New_York',
    'BEGIN:DAYLIGHT',
    'TZOFFSETFROM:-0500',
    'TZOFFSETTO:-0400',
    'TZNAME:EDT',
    'DTSTART:19700308T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU',
    'END:DAYLIGHT',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:-0400',
    'TZOFFSETTO:-0500',
    'TZNAME:EST',
    'DTSTART:19701101T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU',
    'END:STANDARD',
    'END:VTIMEZONE',
    'BEGIN:VEVENT',
    `UID:torneio-diario-${ymd}@nations-commander`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')}`,
    `DTSTART;TZID=America/New_York:${ymd}T${String(TOURNAMENT.hour).padStart(2, '0')}${String(TOURNAMENT.minute).padStart(2, '0')}00`,
    'DURATION:PT1H',
    'RRULE:FREQ=DAILY',
    `SUMMARY:${t('Torneio diário — Nations Commander')}`,
    `DESCRIPTION:${t('A sala abre 15 minutos antes e a partida começa 5 minutos depois do horário. Entre pelo cartão do torneio no menu.')} ${url}`,
    `URL:${url}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT15M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${t('Torneio diário: a sala abriu')}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'torneio-nations-commander.ics';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function TournamentCard() {
  const status = useAppStore((s) => s.connStatus);
  const info = useTournamentStore((s) => s.info);
  const serverHas = useTournamentStore((s) => s.serverHas);
  const [now, setNow] = useState(() => Date.now());
  // ocupado até chegar uma resposta nova do servidor (ou 4 s): guarda o estado do momento do clique
  const [busyFor, setBusyFor] = useState<object | null | false>(false);
  const busy = busyFor !== false && busyFor === info;
  const setBusy = (on: boolean) => setBusyFor(on ? info : false);

  useEffect(() => {
    // o estado vem do servidor remoto (no servidor local do aparelho não há torneio)
    if (status === 'connected' && serverHas && !isLocal()) gameClient.send({ t: 'tournament' });
  }, [status, serverHas]);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  // passou do horário de abrir ou de começar: pede o estado de novo (o servidor também avisa)
  // (servidor 1.8.5 não manda `scheduledAt`/`lateUntil`: aí o horário é o próprio início)
  const lateUntil = info ? (info.lateUntil ?? info.startsAt) : 0;
  const stale =
    info !== null &&
    ((info.phase === 'signup' && now >= info.opensAt) || (info.phase === 'open' && now >= info.startsAt + 2000) || now >= lateUntil + 2000);
  useEffect(() => {
    if (stale && status === 'connected' && serverHas && !isLocal()) gameClient.send({ t: 'tournament' });
  }, [stale, status, serverHas]);
  useEffect(() => {
    if (busy) {
      const id = setTimeout(() => setBusyFor(false), 4000);
      return () => clearTimeout(id);
    }
  }, [busy]);

  if (!info) return null;
  const open = info.phase === 'open';
  const late = info.phase === 'late';
  const scheduledAt = info.scheduledAt ?? info.startsAt;
  const signUp = async (on: boolean) => {
    setBusy(true);
    if (!(await ensureRemote())) return setBusy(false);
    gameClient.send({ t: 'tournament_signup', on });
    // pede a notificação do sistema no clique (o navegador só deixa pedir num gesto do jogador)
    try {
      if (on && typeof Notification !== 'undefined' && Notification.permission === 'default') void Notification.requestPermission();
    } catch {
      // sem notificação: o aviso na tela basta
    }
  };
  const enter = async () => {
    setBusy(true);
    autoFullscreen();
    if (!(await ensureRemote())) return setBusy(false);
    gameClient.send({ t: 'tournament_enter', countryId: preferredCountry() });
  };

  return (
    <Frame innerClassName={`flex flex-col gap-2 p-3 sm:p-4 ${open || late ? 'bg-[linear-gradient(180deg,rgb(226_181_77/0.14),transparent_70%)]' : ''}`} tour="tournament">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Swords size={15} className="text-brass-400" aria-hidden />
        <span className="nc-kicker">Torneio diário</span>
        <span className="ml-auto flex items-center gap-1 text-[11px] text-ink-400">
          <Clock size={12} aria-hidden />
          20h em Washington
        </span>
      </div>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
        <div className="min-w-0">
          <div className="font-display text-xl leading-none font-bold tracking-wide text-ink-100 uppercase">
            {whenLabel(scheduledAt, now)} · <span className="nc-num">{clock(scheduledAt)}</span>
          </div>
          <div className={`mt-1 text-xs ${open || late ? 'font-semibold text-brass-400' : 'text-ink-300'}`}>
            {late
              ? `Em andamento · entrada até ${clock(lateUntil)}`
              : open
                ? `Sala aberta · ${countdown(info.startsAt - now)}`
                : `Partida às ${clock(info.startsAt)} · ${countdown(info.startsAt - now)}`}
          </div>
        </div>
        <div className="ml-auto flex items-center gap-1.5 text-xs text-ink-300">
          <Users size={13} aria-hidden />
          <span className="nc-num font-semibold text-ink-100">{info.count}</span> {info.count === 1 ? 'comandante inscrito' : 'comandantes inscritos'}
        </div>
      </div>
      {info.names.length > 0 && (
        <ul className="flex flex-wrap gap-1" translate="no" aria-label="Inscritos">
          {info.names.map((n) => (
            <li key={n} className="rounded-[3px] border border-ink-700 px-1.5 py-px text-[11px] text-ink-200">
              {n}
            </li>
          ))}
          {info.count > info.names.length && <li className="px-1 text-[11px] text-ink-400">+{info.count - info.names.length}</li>}
        </ul>
      )}
      <p className="text-[11px] text-ink-400">
        {late
          ? 'A partida já começou, mas ainda dá tempo: você entra no lugar de um bot e assume o país dele.'
          : open
            ? 'Entre, escolha o seu país e converse no canal. A partida começa sozinha 5 minutos depois do horário; bots completam as vagas, e quem chegar até 7 minutos depois do início assume um bot.'
            : 'Todo dia, uma partida marcada para juntar os comandantes. Inscreva-se; a sala abre 15 minutos antes do horário e a partida começa 5 minutos depois dele, com bots completando as vagas.'}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {open || late ? (
          <button className="btn btn-primary min-h-8 px-3 text-sm" disabled={busy || status !== 'connected'} onClick={() => void enter()}>
            <LogIn size={15} aria-hidden /> {late ? 'Entrar na partida' : 'Entrar na sala'}
          </button>
        ) : info.signedUp ? (
          <>
            <span className="flex items-center gap-1 text-sm font-semibold text-signal-green">
              <Check size={15} aria-hidden /> Você está inscrito
            </span>
            <button className="btn min-h-7 px-2.5 text-xs" disabled={busy || status !== 'connected'} onClick={() => void signUp(false)}>
              Desistir
            </button>
          </>
        ) : (
          <button className="btn btn-primary min-h-8 px-3 text-sm" disabled={busy || status !== 'connected'} onClick={() => void signUp(true)}>
            <Swords size={15} aria-hidden /> Inscrever-me
          </button>
        )}
        <button className="btn min-h-7 px-2.5 text-xs" title="Lembrete diário na sua agenda (Google, Apple, Outlook)" onClick={() => downloadIcs(info)}>
          <CalendarPlus size={14} aria-hidden /> Agenda
        </button>
        {info.last && (
          <span className="ml-auto flex min-w-0 items-center gap-1 text-[11px] text-ink-400">
            <Trophy size={12} className="shrink-0 text-brass-400" aria-hidden />
            <span className="truncate">
              {`Torneio de ${dayLabel(info.last.day)}:`}{' '}
              <span className="text-ink-200" translate="no">
                {info.last.winners.join(', ')}
              </span>
            </span>
          </span>
        )}
      </div>
    </Frame>
  );
}
