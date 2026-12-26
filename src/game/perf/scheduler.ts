/**
 * Agenda de quadros do KGPS (26/12). O jogo tem trabalhos pesados que não precisam acontecer num quadro exato: capturar o
 * reflexo do cenário, medir a exposição, refazer a névoa ou as fronteiras. Antes cada um rodava quando chegava a hora e às vezes
 * dois ou três caíam no mesmo quadro: um engasgo, com a média de quadros alta. Aqui:
 *
 * - no máximo um trabalho por quadro;
 * - ele espera um quadro com folga (o trabalho do quadro mais o custo já medido dele cabem no orçamento);
 * - cada um tem um prazo: vencido, roda de qualquer jeito, e a imagem nunca fica velha.
 *
 * Nada muda na qualidade: é o mesmo trabalho, em outra ordem. Por isso a agenda vale mesmo com o KGPS desligado e vem antes de
 * qualquer redução. Sem three.js nem relógio próprio: tudo entra por parâmetro (testes em `src/test/agenda.test.ts`).
 */
export interface FrameJob {
  id: string;
  /** Há o que fazer agora? */
  due: (now: number) => boolean;
  /** Um passo do trabalho. */
  run: (now: number) => void;
  /** Quanto pode esperar por um quadro com folga (ms). */
  maxWait: number;
}

interface Entry {
  job: FrameJob;
  since: number | null;
  /** Custo típico de um passo (ms); começa desconhecido. */
  cost: number;
  runs: number;
  late: number;
  worst: number;
}

export interface JobStat {
  id: string;
  costMs: number;
  runs: number;
  /** Quantas vezes o prazo venceu sem um quadro com folga. */
  late: number;
  worstMs: number;
}

/** Custo suposto antes da primeira medição (ms). */
const UNKNOWN_COST = 3;

export class FrameScheduler {
  private readonly entries: Entry[] = [];
  /** Parte do quadro que os trabalhos podem ocupar junto com o jogo (o resto é da placa e do navegador). */
  constructor(private readonly share = 0.7) {}

  add(job: FrameJob): void {
    this.entries.push({ job, since: null, cost: UNKNOWN_COST, runs: 0, late: 0, worst: 0 });
  }

  /**
   * Roda no máximo um trabalho. `spent`: ms já gastos neste quadro; `budget`: ms de um quadro na meta; `clock`: relógio para medir
   * o custo. Devolve o id do que rodou.
   */
  tick(now: number, spent: number, budget: number, clock: () => number): string | null {
    let pick: Entry | null = null;
    let pickLate = -Infinity;
    for (const e of this.entries) {
      if (!e.job.due(now)) {
        e.since = null;
        continue;
      }
      e.since ??= now;
      // o mais perto (ou mais além) do prazo primeiro
      const late = now - e.since - e.job.maxWait;
      if (late > pickLate) {
        pick = e;
        pickLate = late;
      }
    }
    if (!pick) return null;
    if (pickLate < 0 && spent + pick.cost > budget * this.share) return null;
    const t0 = clock();
    pick.job.run(now);
    const ms = Math.max(0, clock() - t0);
    pick.cost = pick.runs ? pick.cost + (ms - pick.cost) * 0.25 : ms;
    pick.runs++;
    if (pickLate >= 0) pick.late++;
    pick.worst = Math.max(pick.worst, ms);
    pick.since = null;
    return pick.job.id;
  }

  /** Para o relatório do KGPS. */
  stats(): JobStat[] {
    const r = (v: number): number => Math.round(v * 100) / 100;
    return this.entries.map((e) => ({ id: e.job.id, costMs: r(e.runs ? e.cost : 0), runs: e.runs, late: e.late, worstMs: r(e.worst) }));
  }
}
