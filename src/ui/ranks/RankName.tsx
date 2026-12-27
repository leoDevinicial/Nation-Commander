import { rankGrade, type RankDef } from '../../../shared/rank.ts';

/** Nome e grau em textos separados: cada um se traduz sozinho. */
export function RankName({ rank, className = '' }: { rank: RankDef; className?: string }) {
  return (
    <span className={className}>
      <span>{rank.name}</span>
      {rank.grade > 0 && (
        <>
          {' '}
          <span translate="no">{rankGrade(rank)}</span>
        </>
      )}
    </span>
  );
}
