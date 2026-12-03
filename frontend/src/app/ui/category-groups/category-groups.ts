/** Um grupo de opções de subcategoria sob o nome da categoria (vira um `<optgroup>`). */
export interface CategoryGroup<T> {
  readonly categoryName: string;
  readonly options: readonly T[];
}

/**
 * Agrupa as opções de subcategoria pela categoria, sem reordenar: as categorias ficam na ordem em
 * que aparecem pela primeira vez e as subcategorias, na ordem relativa em que vieram.
 */
export function groupByCategory<T extends { readonly categoryName: string }>(
  options: readonly T[],
): CategoryGroup<T>[] {
  const groups = new Map<string, T[]>();
  for (const option of options) {
    const group = groups.get(option.categoryName);
    if (group) group.push(option);
    else groups.set(option.categoryName, [option]);
  }
  return [...groups].map(([categoryName, grouped]) => ({ categoryName, options: grouped }));
}
