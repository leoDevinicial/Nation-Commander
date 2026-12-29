import type { Clip } from '../../game/audio/AudioService.ts';
import type { Lang } from '../../i18n/index.ts';
import type { SkirmishPhase } from '../../../shared/skirmish/script.ts';
import type { OpeningStep, SceneShot } from '../../../shared/skirmish/opening.ts';

/**
 * Vozes da abertura (29/12, `docs/AJUDANTE_DE_ORDENS.md`): três pessoas, cada uma com a sua. Os arquivos saem de `scripts/abertura-vozes.py`, já
 * recortados; mudou algum, rodar também `scripts/labios.py` e conferir os tempos daqui. O francês não tem o capítulo 5 gravado: nele, quem pede a
 * primeira ordem é o sargento.
 */
const say = (...lines: string[]): Clip[] => lines.map((l) => ({ id: `abertura-${l}` }));

/** Quem fala, para a legenda e o retrato: nome e onde está. */
export interface Speaker {
  name: string;
  post: string;
}
const VIDAL: Speaker = { name: 'Comandante Henderson', post: 'Estado-maior' };
const LIN: Speaker = { name: 'Cabo Lin', post: 'Central de rádio' };
const MORENO: Speaker = { name: 'Sargento Moreno', post: 'Linha de frente' };
export const SCENE_SPEAKER: Partial<Record<SceneShot, Speaker>> = { greet: VIDAL, alarm: LIN, post: MORENO };
export const stepSpeaker = (step: OpeningStep, lang: Lang): Speaker => (step === 'stand' ? LIN : step === 'order' && lang === 'fr' ? MORENO : VIDAL);

/** Segundo em que acaba o cumprimento e começa "Este é o seu país.": é ali que a imagem corta para a capital. */
const WELCOME: Record<Lang, number> = { pt: 1.74, en: 1.43, es: 1.63, fr: 1.36 };
/** Duração das outras duas falas da cena. */
const WAR: Record<Lang, number> = { pt: 2.19, en: 1.78, es: 1.71, fr: 2.08 };
const READY: Record<Lang, number> = { pt: 3.58, en: 3.03, es: 3.79, fr: 2.56 };
/** Falas da cena: a tomada em que cada uma começa, e quantos segundos depois. O cumprimento atravessa o corte para a capital. */
export const SCENE_CUE: Partial<Record<SceneShot, number>> = { greet: 0.75, alarm: 0.9, post: 0.4 };

export function sceneVoice(shot: SceneShot): Clip[] {
  return shot === 'greet' ? say('bemvindo') : shot === 'alarm' ? say('guerra') : shot === 'post' ? say('pronto') : [];
}

/** Duração de cada tomada (s): as dos rostos acompanham a fala na língua da pessoa. */
export const sceneSecs = (lang: Lang): Record<SceneShot, number> => ({ greet: SCENE_CUE.greet! + WELCOME[lang], home: 2.6, alarm: SCENE_CUE.alarm! + WAR[lang] + 0.2, enemy: 2.2, post: SCENE_CUE.post! + READY[lang] + 0.1, army: 2.7 });

/** Fala de cada passo; no toque, a que manda usar o botão direito não toca. */
export function stepVoice(step: OpeningStep, lang: Lang, touch: boolean): Clip[] {
  switch (step) {
    case 'order':
      return lang === 'fr' ? say('ordens') : touch ? say('patrulha') : say('patrulha', 'atacar');
    case 'look':
      return lang === 'fr' ? say('camera') : say('eliminada', 'camera');
    case 'reinforce':
      return say('reforcos');
    case 'stand':
      return say('ataque');
    case 'choice':
      return say('vitoria');
    default:
      return [];
  }
}

/** Quem continua a batalha ouve o comandante Henderson mais uma vez, no ataque final. */
export const phaseVoice = (phase: SkirmishPhase): Clip[] => (phase === 'finish' ? say('final') : []);
