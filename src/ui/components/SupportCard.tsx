import { ExternalLink, HeartHandshake } from 'lucide-react';

/** Página do projeto no Patreon (22/11). */
export const PATREON_URL = 'https://patreon.com/NationsCommander?utm_medium=unknown&utm_source=join_link&utm_campaign=creatorshare_creator&utm_content=copyLink';

/**
 * Convite para apoiar o jogo no menu (22/11, pedido do responsável): em tom amistoso, pedindo ajuda para contratar servidores melhores, com o botão para o Patreon.
 */
export function SupportCard() {
  return (
    <aside className="panel w-full p-3 sm:p-4" aria-labelledby="support-title">
      <h2 id="support-title" className="nc-title text-lg leading-tight text-ink-100">
        Ajude a gente a ter servidores melhores
      </h2>
      <p className="mt-1 text-[13px] leading-snug text-ink-300 [@media(max-height:520px)]:text-xs">
        O Nations Commander é grátis. Com o seu apoio, contratamos servidores mais fortes, com menos quedas. Qualquer valor ajuda!
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <a className="btn px-3" href={PATREON_URL} target="_blank" rel="noopener noreferrer">
          <HeartHandshake size={16} aria-hidden />
          Apoiar no Patreon
          <ExternalLink size={13} aria-hidden />
        </a>
        <span className="text-xs text-ink-400 [@media(max-height:520px)]:hidden">Sem vantagem na partida: só agradecimentos e novidades.</span>
      </div>
    </aside>
  );
}
