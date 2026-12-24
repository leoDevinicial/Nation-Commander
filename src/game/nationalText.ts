import { GLOBAL_EVENTS } from '../../shared/strategic/globalEvents.ts';
import { countryName } from '../../shared/data/countries.ts';
import type { TreatyType } from '../../shared/strategic/Diplomacy.ts';
import type { NationalEvent } from '../../shared/strategic/NationalSimulation.ts';
import { techLabel } from '../../shared/strategic/technologies.ts';
import { isGreatWarMatch } from '../ui/epoch/arsenal.ts';
import { formatPct, formatUsd } from '../lib/format.ts';

const INDICATOR = { inflation: 'Inflação', approval: 'Aprovação do governo', growth: 'Crescimento do PIB' } as const;

export const TREATY_LABEL: Record<TreatyType, string> = {
  trade: 'Acordo comercial',
  alliance: 'Acordo de defesa',
  sanctions: 'Sanções',
  nonaggression: 'Pacto de não agressão',
};

const PROPOSAL_LABEL: Record<string, string> = { trade: 'acordo comercial', alliance: 'acordo de defesa', sanctions: 'pedido de sanções', nonaggression: 'pacto de não agressão' };

/**
 * Texto de um evento nacional. Cada frase deriva só dos campos do evento: números vêm do
 * registro, causas só são citadas quando o motor as registrou.
 * `nameOf` devolve o nome do país de uma nação (jogador ou governo da IA).
 */
export function describeNationalEvent(e: NationalEvent, mySlot: number, nameOf: (id: number) => string): { text: string; tone: 'info' | 'good' | 'warn' | 'bad' } | null {
  if (e.type === 'diplomacy') return describeDiplomatic(e.event, mySlot, nameOf);
  if (e.type === 'global_event') {
    const g = GLOBAL_EVENTS[e.id];
    return e.phase === 'start' ? { text: `Evento global: ${g.label}. ${g.description}`, tone: 'warn' } : { text: `Fim do evento global: ${g.label}`, tone: 'info' };
  }
  const mine = e.slot === mySlot;
  const who = mine ? 'Nosso país' : nameOf(e.slot);
  switch (e.type) {
    case 'research_completed':
      return { text: `${mine ? 'Pesquisa concluída' : `${who} concluiu pesquisa`}: ${techLabel(e.techId, isGreatWarMatch())}`, tone: mine ? 'good' : 'warn' };
    case 'protest': {
      // protestos em países fora da partida não poluem o painel
      if (e.slot >= 100) return null;
      const causes = e.causes.map((c) => c.label.toLowerCase()).join(', ');
      return {
        text: `Protestos em ${mine ? 'nosso país' : nameOf(e.slot)} (aprovação ${formatPct(e.approval, 0)})${causes ? ` — principais fatores negativos: ${causes}` : ''}`,
        tone: mine ? 'bad' : 'info',
      };
    }
    case 'threshold': {
      if (!mine) return null;
      const label = INDICATOR[e.indicator];
      if (e.indicator === 'growth') {
        return e.direction === 'down'
          ? { text: `Economia em contração: crescimento anualizado de ${formatPct(e.value)}`, tone: 'bad' }
          : { text: `Economia volta a crescer: ${formatPct(e.value)} anualizado`, tone: 'good' };
      }
      const bad = e.indicator === 'approval' ? e.direction === 'down' : e.direction === 'up';
      const verb = e.direction === 'up' ? 'ultrapassou' : 'caiu abaixo de';
      return { text: `${label} ${verb} ${e.threshold}% (agora ${formatPct(e.value)})`, tone: bad ? 'bad' : 'good' };
    }
    case 'operation': {
      const outcome = { victory: 'vitória', defeat: 'derrota', retreat: 'recuo', stalemate: 'impasse (recuo)' }[e.outcome];
      const target = e.target === mySlot ? 'nosso país' : nameOf(e.target);
      const text = `${mine ? 'Nossa operação' : `Operação de ${nameOf(e.slot)}`} em ${e.sector} (${target}): ${outcome} — ${e.lost} de ${e.sent} unidades perdidas, ${e.enemyLost} baixas inimigas, ${formatUsd(e.usd)}${e.occupied ? '; região ocupada' : ''}`;
      return { text, tone: mine ? (e.outcome === 'victory' ? 'good' : 'warn') : e.target === mySlot ? 'bad' : 'info' };
    }
    case 'military_strike': {
      const attacker = mine ? 'Nossas forças' : nameOf(e.slot);
      const victim = e.victim === mySlot ? 'nosso país' : nameOf(e.victim);
      const what = e.kind === 'missile' ? 'míssil' : 'ataque aéreo';
      const result = e.intercepted ? 'interceptado' : `${e.damage} de dano${e.destroyed ? `, ${e.destroyed} estrutura(s) destruída(s)` : ''}${e.oilLost ? `, ${e.oilLost} de petróleo perdidos` : ''}`;
      return { text: `${attacker}: ${what} contra ${victim} (${result}) — repercussão diplomática negativa`, tone: mine ? 'warn' : e.victim === mySlot ? 'bad' : 'info' };
    }
    case 'budget_changed':
      return mine ? { text: `Novo orçamento em vigor: saldo de ${formatPct(-e.deficitPctGdp)} do PIB`, tone: 'info' } : null;
    case 'policy':
      return mine ? { text: e.text, tone: e.tone } : null;
    case 'satellite':
      return mine
        ? { text: '🛰 Satélite em órbita! O mapa inteiro está visível em tempo real (só as minas continuam escondidas). Orgulho nacional: aprovação em alta.', tone: 'good' }
        : { text: `🛰 ${nameOf(e.slot)} pôs um satélite em órbita: vê todo o teatro de operações em tempo real.`, tone: 'bad' };
    case 'nuclear_shock': {
      const victim = e.victim === mySlot ? 'nosso país' : nameOf(e.victim);
      return {
        text: `☢ ${mine ? 'Lançamos' : `${nameOf(e.slot)} lançou`} um míssil nuclear contra ${victim}. A economia mundial entra em choque por meses: a coleta, a logística e a aprovação de todos os países pioram.`,
        tone: 'bad',
      };
    }
  }
}

function describeDiplomatic(
  e: Extract<NationalEvent, { type: 'diplomacy' }>['event'],
  mySlot: number,
  nameOf: (id: number) => string,
): { text: string; tone: 'info' | 'good' | 'warn' | 'bad' } | null {
  switch (e.type) {
    case 'treaty_signed': {
      const t = e.treaty;
      if (t.type === 'sanctions') {
        if (t.b === mySlot) return { text: `${nameOf(t.a)} impôs sanções contra nosso país`, tone: 'bad' };
        if (t.a === mySlot) return { text: `Sanções contra ${nameOf(t.b)} em vigor`, tone: 'info' };
        return { text: `${nameOf(t.a)} impôs sanções contra ${nameOf(t.b)}`, tone: t.b < 100 ? 'good' : 'info' };
      }
      const involved = t.a === mySlot || t.b === mySlot;
      const other = t.a === mySlot ? t.b : t.a;
      if (t.pact || t.team) {
        const what = t.type === 'alliance' ? 'Aliança' : 'Pacto de não agressão';
        return involved ? { text: `Acordo firmado com ${nameOf(other)} (${what.toLowerCase()})${t.type === 'alliance' ? ': visão compartilhada, envio de recursos e de tropas liberados' : ': nenhum dos dois pode atacar o outro'}`, tone: 'good' } : { text: `${nameOf(t.a)} e ${nameOf(t.b)} firmaram ${what.toLowerCase()}`, tone: 'warn' };
      }
      return involved
        ? { text: `${TREATY_LABEL[t.type]} assinado com ${nameOf(other)} (até o dia ${t.endDay})`, tone: 'good' }
        : { text: `${nameOf(t.a)} e ${nameOf(t.b)} assinaram ${TREATY_LABEL[t.type].toLowerCase()}`, tone: 'warn' };
    }
    case 'proposal_rejected': {
      if (e.from !== mySlot) return null;
      const neg = e.reasons.filter((r) => r.value < 0).map((r) => r.label.toLowerCase());
      return { text: `${nameOf(e.to)} recusou o ${PROPOSAL_LABEL[e.proposal] ?? e.proposal}${neg.length ? ` — pesaram contra: ${neg.join(', ')}` : ' — interesse insuficiente'}`, tone: 'warn' };
    }
    case 'treaty_ended': {
      const t = e.treaty;
      if (t.a !== mySlot && t.b !== mySlot) return null;
      const other = t.a === mySlot ? t.b : t.a;
      const how = e.reason === 'expired' ? 'expirou' : e.reason === 'war' ? 'foi rompido pela guerra' : 'foi encerrado';
      return { text: `${TREATY_LABEL[t.type]} com ${nameOf(other)} ${how}`, tone: e.reason === 'war' ? 'bad' : 'info' };
    }
    case 'money_sent':
      if (e.from === mySlot) return { text: `${formatUsd(e.amountUsd)} enviados do caixa para ${nameOf(e.to)}`, tone: 'info' };
      return e.to === mySlot ? { text: `${nameOf(e.from)} enviou ${formatUsd(e.amountUsd)} ao nosso caixa`, tone: 'good' } : null;
    case 'aid_sent':
      return e.from === mySlot ? { text: `Ajuda de ${formatUsd(e.amountUsd)} enviada para ${nameOf(e.to)}`, tone: 'info' } : null;
    case 'contact_started':
      return e.from === mySlot
        ? { text: `Missão de contato a caminho de ${nameOf(e.to)} (${formatUsd(e.costUsd)}; conclusão no dia ${e.dueDay})`, tone: 'info' }
        : { text: `${nameOf(e.from)} enviou uma missão de contato ao nosso país`, tone: 'info' };
    case 'discovered': {
      const via = e.via === 'contato' ? 'missão de contato concluída' : e.via === 'terceiros' ? 'noticiário internacional sobre um tratado' : 'presença no teatro de operações';
      return { text: `Contato estabelecido com ${nameOf(e.target)} (${via})`, tone: 'good' };
    }
    case 'war_declared': {
      if (e.by === mySlot)
        return { text: `Declaramos guerra contra ${nameOf(e.target)}: mobilização de ${formatUsd(e.costs.usd)}, ${e.costs.supplies} suprimentos e ${e.costs.oil} de combustível`, tone: 'bad' };
      if (e.target === mySlot) return { text: `${nameOf(e.by)} declarou guerra ao nosso país — as forças do teatro já podem se enfrentar`, tone: 'bad' };
      return { text: `Guerra declarada: ${nameOf(e.by)} contra ${nameOf(e.target)}`, tone: 'warn' };
    }
    case 'pact_offered': {
      const o = e.offer;
      const what = PROPOSAL_LABEL[o.treaty];
      if (o.from === mySlot) return { text: `Convite de ${what} enviado para ${nameOf(o.to)} (resposta até o dia ${o.expiresDay})`, tone: 'info' };
      return { text: `${nameOf(o.from)} propõe ${what === 'acordo de defesa' ? 'uma aliança' : `um ${what}`} — responda na aba Diplomacia`, tone: 'warn' };
    }
    case 'pact_declined': {
      const what = PROPOSAL_LABEL[e.treaty];
      if (e.from === mySlot) return { text: e.expired ? `${nameOf(e.to)} não respondeu ao convite de ${what}` : `${nameOf(e.to)} recusou o ${what}`, tone: 'warn' };
      return e.expired ? null : { text: `Recusamos o ${what} com ${nameOf(e.from)}`, tone: 'info' };
    }
    case 'pact_broken': {
      const t = e.treaty;
      const what = t.type === 'alliance' ? 'a aliança' : 'o pacto de não agressão';
      const other = t.a === e.breaker ? t.b : t.a;
      if (e.breaker === mySlot) return { text: `Rompemos ${what} com ${nameOf(other)}: indenização de ${formatUsd(e.indemnityUsd)} paga`, tone: 'warn' };
      if (other === mySlot) return { text: `${nameOf(e.breaker)} rompeu ${what} conosco e pagou ${formatUsd(e.indemnityUsd)} de indenização`, tone: 'bad' };
      return { text: `${nameOf(e.breaker)} rompeu ${what} com ${nameOf(other)}`, tone: 'warn' };
    }
    case 'pacts_dissolved':
      return { text: 'Só restaram nações com pacto entre si: as alianças e pactos foram desfeitos e a guerra continua até sobrar um', tone: 'bad' };
  }
}

export function makeNameOf(players: { slot: number; countryId: string }[], npcs: { id: number; countryId: string }[]): (id: number) => string {
  return (id) => {
    const p = players.find((x) => x.slot === id);
    if (p) return countryName(p.countryId);
    const n = npcs.find((x) => x.id === id);
    return n ? countryName(n.countryId) : `#${id}`;
  };
}
