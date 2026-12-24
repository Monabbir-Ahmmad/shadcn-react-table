"use client"
"use no memo"

import * as React from "react"

const sameItems = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((value, i) => Object.is(value, b[i]))

interface RowEntry {
  select: () => readonly unknown[]
  last: readonly unknown[]
  update: () => void
}

/**
 * One table-store subscription for all body rows. Each mounted row registers
 * what it reads (its selection and editing state); on a state change the hub
 * compares those values and wakes only the rows whose values changed. Cheaper
 * than a subscription per row, which would also run on every full render.
 */
export class RowStateHub {
  private rows = new Map<string, RowEntry>()
  private lastSources: readonly unknown[]
  private getSources: () => readonly unknown[]

  /** @param getSources The state the rows' values come from: a change
   *  anywhere else (sorting, density…) skips the per-row comparison. */
  constructor(getSources: () => readonly unknown[]) {
    this.getSources = getSources
    this.lastSources = getSources()
  }

  /** @param rendered The values the row was drawn with. */
  register(
    key: string,
    select: () => readonly unknown[],
    rendered: readonly unknown[],
    update: () => void
  ): () => void {
    this.rows.set(key, { select, last: rendered, update })
    this.refresh(key, rendered)
    return () => {
      if (this.rows.get(key)?.update === update) this.rows.delete(key)
    }
  }

  /** The row was drawn, with these values. Wakes it when they changed since:
   *  while it was drawn, or while its effects were off in a hidden tree. */
  refresh(key: string, rendered: readonly unknown[]) {
    const entry = this.rows.get(key)
    if (!entry) return
    entry.last = rendered
    this.compare(entry)
  }

  private compare(entry: RowEntry) {
    const next = entry.select()
    if (sameItems(entry.last, next)) return
    entry.last = next
    entry.update()
  }

  /** Wakes the rows whose values changed. */
  notify() {
    const sources = this.getSources()
    if (sameItems(this.lastSources, sources)) return
    this.lastSources = sources
    for (const entry of this.rows.values()) this.compare(entry)
  }
}

export const RowStateHubContext = React.createContext<RowStateHub | null>(null)

/** Subscribes the hub to the table store for the body's lifetime. */
export function useRowStateHub(
  store: {
    subscribe: (listener: () => void) => { unsubscribe: () => void }
  },
  getSources: () => readonly unknown[]
): RowStateHub {
  const [hub] = React.useState(() => new RowStateHub(getSources))
  React.useEffect(() => {
    const subscription = store.subscribe(() => hub.notify())
    // What changed before: another effect of the same mount ran first, or the
    // table was in a hidden tree.
    hub.notify()
    return () => subscription.unsubscribe()
  }, [store, hub])
  return hub
}

/**
 * Registers a row with the hub: it re-renders when its own values change,
 * even when the body does not.
 */
export function useRowState(key: string, select: () => readonly unknown[]) {
  const hub = React.useContext(RowStateHubContext)
  const [, update] = React.useReducer((n: number) => n + 1, 0)
  // What this render draws, to tell a change that comes before the effects.
  const rendered = select()
  const latest = React.useRef({ select, rendered })
  React.useLayoutEffect(() => {
    latest.current = { select, rendered }
    hub?.refresh(key, rendered)
  })
  React.useLayoutEffect(
    () =>
      hub?.register(
        key,
        () => latest.current.select(),
        latest.current.rendered,
        update
      ),
    [hub, key]
  )
}
