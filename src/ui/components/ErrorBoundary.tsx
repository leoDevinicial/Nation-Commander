import { Component, type ErrorInfo, type ReactNode } from 'react';
import { errorText, reportDiag } from '../../lib/clientDiag.ts';

/** Recomeços automáticos aceitos nesta janela; além disso, mostra a tela de erro. */
const AUTO_RETRIES = 2;
const WINDOW_MS = 30_000;

/**
 * Erro ao desenhar a interface (22/12): antes o React apagava a página inteira e só restava recarregar. Agora a interface
 * é montada de novo sozinha (a conexão e a partida vivem fora do React e continuam); se o erro insistir, aparece um
 * aviso com o botão de recarregar.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean; stuck: boolean }> {
  override state = { failed: false, stuck: false };
  private readonly at: number[] = [];

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    const where = (info.componentStack ?? '').trim().split('\n').slice(0, 4).map((l) => l.trim()).join(' < ');
    reportDiag('error', `interface: ${errorText(error).slice(0, 420)} | ${where}`);
    const now = Date.now();
    while (this.at.length && now - this.at[0]! > WINDOW_MS) this.at.shift();
    this.at.push(now);
    if (this.at.length <= AUTO_RETRIES) setTimeout(() => this.setState({ failed: false }), 0);
    else this.setState({ stuck: true });
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    if (!this.state.stuck) return null;
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center" role="alert">
        <p className="text-ink-100">A interface parou por um erro.</p>
        <p className="max-w-md text-sm text-ink-400">Recarregue a página: a partida em andamento continua de onde está.</p>
        <button className="btn btn-primary" onClick={() => location.reload()}>
          Recarregar
        </button>
      </div>
    );
  }
}
