/**
 * Proteção contra quem mexe na página por fora do React (22/12): o tradutor automático do navegador e algumas extensões
 * trocam os textos por `<font>…</font>`. Quando o React ia inserir ou tirar algo ao lado de um texto trocado, o
 * navegador recusava (`insertBefore`/`removeChild`: "não é filho deste nó"), o React desmontava a página inteira e o
 * jogador saía da partida para recarregar. Em 20/12 isso tirou um jogador 4 vezes em menos de um minuto.
 *
 * Com a proteção, o nó que sumiu não é mais motivo de erro: o novo entra no lugar de quem o contém, ou no fim. Só age
 * quando a operação ia falhar; no resto, é a do navegador.
 */
type NodeProto = Pick<Node, 'insertBefore' | 'removeChild'>;

/** Filho direto de `parent` que contém `node` (null: não está ali dentro). */
function childHolding(parent: Node, node: Node): Node | null {
  let n: Node | null = node;
  while (n && n.parentNode !== parent) n = n.parentNode;
  return n;
}

export function installDomGuard(proto: NodeProto = Node.prototype, onRepair: (what: string) => void = () => {}): void {
  const { insertBefore, removeChild } = proto;
  proto.insertBefore = function <T extends Node>(this: Node, node: T, ref: Node | null): T {
    if (ref && ref.parentNode !== this) {
      onRepair('insertBefore');
      return insertBefore.call(this, node, childHolding(this, ref)) as T;
    }
    return insertBefore.call(this, node, ref) as T;
  };
  proto.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child && child.parentNode !== this) {
      onRepair('removeChild');
      const holder = childHolding(this, child);
      if (holder) removeChild.call(this, holder);
      return child;
    }
    return removeChild.call(this, child) as T;
  };
}
