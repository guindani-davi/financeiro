/**
 * Move `id` uma posição para cima (-1) ou para baixo (+1) entre os itens visíveis e devolve
 * a nova ordem de TODOS os itens (os escondidos, como os arquivados, ficam onde estavam).
 * `null` quando não há para onde mover.
 */
export function moveAmongVisible(
  allIds: readonly string[],
  visibleIds: readonly string[],
  id: string,
  direction: -1 | 1,
): string[] | null {
  const position = visibleIds.indexOf(id);
  const neighbor = visibleIds[position + direction];
  if (position < 0 || neighbor === undefined) {
    return null;
  }
  const order = [...allIds];
  const from = order.indexOf(id);
  const to = order.indexOf(neighbor);
  order[from] = neighbor;
  order[to] = id;
  return order;
}
