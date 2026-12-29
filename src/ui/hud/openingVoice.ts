import type { Clip } from '../../game/audio/AudioService.ts';
import type { Lang } from '../../i18n/index.ts';
import type { SkirmishPhase } from '../../../shared/skirmish/script.ts';
import type { OpeningStep, SceneShot } from '../../../shared/skirmish/opening.ts';

/**
 * Voz da abertura (29/12): o narrador do tutorial, com as falas que já existem (`public/narration/`). Algumas servem só até certo ponto:
 * `CUT` diz o segundo em que a frase certa acaba em cada língua (medido no silêncio entre as frases). Trocar uma gravação pede medir de novo.
 * O francês não tem o capítulo 5 gravado: ali fica o aviso do assessor, ou só a legenda.
 */
const CUT: Record<string, Record<Lang, number>> = {
  /** "Comandante, bem-vindo. Este é o seu país." */
  '1.1': { pt: 3, en: 3.12, es: 2.95, fr: 2.6 },
  /** "Selecione as suas tropas e clique com o botão direito no inimigo para atacar." */
  '5.2': { pt: 4.25, en: 3.05, es: 4.03, fr: 0 },
  /** "Vitória! Você já sabe o essencial." */
  '9.4': { pt: 2.6, en: 2.8, es: 2.6, fr: 3.18 },
};
const say = (id: string, lang: Lang): Clip => ({ id, ...(CUT[id]?.[lang] ? { to: CUT[id][lang] } : {}) });

/** Segundo de "1.1" em que acaba o cumprimento e começa "Este é o seu país.": é ali que a imagem corta para a capital. */
const WELCOME: Record<Lang, number> = { pt: 1.66, en: 1.34, es: 1.5, fr: 1.24 };
/** Falas da cena: a tomada em que cada uma começa, e quantos segundos depois. O cumprimento atravessa o corte para a capital. */
export const SCENE_CUE: Partial<Record<SceneShot, number>> = { greet: 0.75, alarm: 0.85 };

export function sceneVoice(shot: SceneShot, lang: Lang): Clip[] {
  return shot === 'greet' ? [say('1.1', lang)] : shot === 'alarm' ? [say('aviso-war_us', lang)] : [];
}

/** Duração de cada tomada (s): as do ajudante acompanham a fala na língua da pessoa. */
export const sceneSecs = (lang: Lang): Record<SceneShot, number> => ({ greet: SCENE_CUE.greet! + WELCOME[lang], home: 2.7, alarm: 2.95, enemy: 2.3, army: 2.9 });

/** Fala de cada passo; no toque, a que manda usar o botão direito não toca. */
export function stepVoice(step: OpeningStep, lang: Lang, touch: boolean): Clip[] {
  switch (step) {
    case 'order':
      if (lang === 'fr') return [say('aviso-attack', lang)];
      return touch ? [say('5.1', lang)] : [say('5.1', lang), say('5.2', lang)];
    case 'look':
      return [...(lang === 'fr' ? [] : [say('5.3', lang)]), say('1.2', lang)];
    case 'reinforce':
      return [say('4.3', lang)];
    case 'stand':
      return lang === 'fr' ? [] : [say('aviso-attack', lang)];
    case 'choice':
      return [say('9.4', lang)];
    default:
      return [];
  }
}

/** Quem continua a batalha ouve o narrador mais uma vez, no ataque final. */
export const phaseVoice = (phase: SkirmishPhase, lang: Lang): Clip[] => (phase === 'finish' ? [say('9.1', lang)] : []);
