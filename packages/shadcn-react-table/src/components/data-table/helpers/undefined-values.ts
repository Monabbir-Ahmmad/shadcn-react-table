import { stockFeatures, type TableFeature } from "@tanstack/react-table"

// TanStack takes an own key holding `undefined` at its word: a state slice is
// then controlled and stuck on its initial value, an initial value erases the
// default, and an option replaces TanStack's own. Consumers write such keys
// all the time (`state: { sorting: props.sorting }`), meaning "not given".

/** `source` without the keys that hold `undefined`. */
export function withoutUndefined<T extends object>(source: T): T {
  return Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined)
  ) as T
}

/**
 * `base` with the layers over it, later ones winning. A key that holds
 * `undefined` in a layer (`search: brand ? BrandSearch : undefined`) means "not
 * given" and leaves the value below it.
 */
export function mergeDefined<T extends object>(
  base: T,
  ...layers: (Partial<T> | undefined)[]
): T {
  return Object.assign(
    {},
    base,
    ...layers.map((layer) => layer && withoutUndefined(layer))
  ) as T
}

/**
 * `options` with TanStack's own default in place of `undefined`, for the
 * options that have one (the change handlers, `paginateExpandedRows`,
 * `isMultiSortEvent`…). `table` is `null` until it is built; the key is left
 * out then, and TanStack fills it in.
 *
 * Later the key must stay: TanStack merges each render's options over the last
 * ones, so leaving out an option that went from a value to `undefined` would
 * keep the old value. That is also why the others keep their `undefined`.
 */
export function withOptionDefaults<T extends object>(
  options: T,
  table: object | null
): T {
  if (!Object.values(options).includes(undefined)) return options
  if (!table) return withoutUndefined(options)
  const defaults: Record<string, unknown> = Object.assign(
    {},
    ...(Object.values(stockFeatures) as TableFeature[]).map((feature) =>
      feature.getDefaultTableOptions?.(table as never)
    )
  )
  return Object.fromEntries(
    Object.entries(options).map(([key, value]) => [
      key,
      value === undefined ? defaults[key] : value,
    ])
  ) as T
}
