"use client"

import * as React from "react"
import {
  functionalUpdate,
  makeStateUpdater,
  type ColumnFiltersState,
  type OnChangeFn,
  type Updater,
} from "@tanstack/react-table"

import { toStableInstance } from "../helpers/stable-instance"
import type { DataTableState } from "../helpers/table-state"

/** How long filter fields wait for a pause in typing under `manualFiltering`,
 *  so each keystroke doesn't send a request. */
export const MANUAL_FILTER_DELAY = 300

/** How long the state may still bring back older values once it holds the last
 *  one that was sent, or take to answer once the user has left the field. */
const ECHO_GRACE = 1000

type FilterText = string | number

/** A value on its way to the table state. */
interface Sent<T> {
  value: T
  /** Milliseconds from the write before it to this one. */
  gap: number
  /** The state has since shown the text of the last write: this one was stored
   *  with it, or is still to come from state that stores every write on its
   *  own. */
  late?: boolean
}

// Compared as text: a consumer that stores numbers hands back 10 for "10".
const keyOf = (value: FilterText | readonly FilterText[]) =>
  JSON.stringify(Array.isArray(value) ? value.map(String) : String(value))

export type FilterState = Pick<DataTableState, "columnFilters" | "globalFilter">
type FilterSlice = keyof FilterState
type FilterRequest = (slice: FilterSlice, updater: Updater<unknown>) => void

const requestListeners = new WeakMap<object, Set<FilterRequest>>()

/**
 * The table's change handlers for its filters: they tell the mounted filter
 * fields about each change before the consumer (or the table) stores it. The
 * state alone can't: a reset of text that has not reached it yet leaves the
 * state as it is.
 */
export function createFilterChangeHandlers(
  getTable: () => object | null,
  handlers: {
    onColumnFiltersChange?: OnChangeFn<ColumnFiltersState>
    onGlobalFilterChange?: OnChangeFn<FilterState["globalFilter"]>
  }
) {
  const handler =
    <V>(slice: FilterSlice, onChange?: OnChangeFn<V>): OnChangeFn<V> =>
    (updater) => {
      const table = getTable()
      if (!table) return
      requestListeners
        .get(table)
        ?.forEach((notify) => notify(slice, updater as Updater<unknown>))
      if (onChange) onChange(updater)
      else makeStateUpdater(slice, table as never)(updater as never)
    }
  return {
    onColumnFiltersChange: handler(
      "columnFilters",
      handlers.onColumnFiltersChange
    ),
    onGlobalFilterChange: handler(
      "globalFilter",
      handlers.onGlobalFilterChange
    ),
  }
}

interface FilterDraftParams<T> {
  table: { getState: () => FilterState }
  /** The filter's value in the table state. */
  value: T
  /** Reads that value from a state. */
  read: (state: FilterState) => T
  /** The state as it would be with that value. */
  write: (state: FilterState, value: T) => FilterState
  /** Puts a value in the table state. */
  commit: (value: T) => void
  /** Milliseconds without typing before a change is committed. Left out, each
   *  change is committed at once, in the event that made it. */
  delay?: number
  /** Changing it (the filter mode) drops whatever was typed for the old one. */
  resetKey?: string
  /** Called when the value was changed from outside: while rendering, or with
   *  `isRequest` as the change is asked for. */
  onExternalChange?: (value: T, isRequest: boolean) => void
}

export interface FilterDraft<T> {
  /** What the field shows. */
  draft: T
  /** The user typed: shown at once, committed after `delay`. */
  change: (next: T) => void
  /** Shown and committed at once, whatever the `delay` (a clear button). */
  commitNow: (next: T) => void
  /** The user left the field: commits what still waits for the `delay`, if
   *  anything. */
  flush: () => void
}

/**
 * The text of a filter field (the global search, a column filter) while it is
 * on its way to the table state. The field shows its own draft, so state that
 * is stored late or a delayed commit never takes back a keystroke. A value set
 * from outside wins over the draft. What still waits when the field unmounts
 * is committed.
 */
export function useFilterDraft<
  T extends FilterText | readonly [FilterText, FilterText],
>({
  table,
  value,
  read,
  write,
  commit,
  delay,
  resetKey,
  onExternalChange,
}: FilterDraftParams<T>): FilterDraft<T> {
  const [draft, setDraft] = React.useState(value)

  // Values this field committed that the table state has not reflected yet.
  // Controlled state that stores them late (router / async state) echoes them
  // back while the user types on; an echo must not replace the newer draft.
  const [inFlight, setInFlight] = React.useState<Sent<T>[]>([])
  const sentKeys = inFlight.map((sent) => keyOf(sent.value))

  // The first of the writes that may be stored already, and the one the state
  // did not bring back in time.
  const doubted = inFlight[0]?.late ? inFlight[0] : undefined
  const [overdue, setOverdue] = React.useState<Sent<T>>()

  // Outside changes (a reset, controlled state) win over the draft. Adjusted
  // during render (React's "derive state from a prop change" pattern) rather
  // than in an effect, which lint forbids. While typing with a delay `value`
  // is unchanged, so the draft is kept.
  const valueKey = keyOf(value)
  const [seen, setSeen] = React.useState({ valueKey, resetKey })
  if (seen.valueKey !== valueKey || seen.resetKey !== resetKey) {
    setSeen({ valueKey, resetKey })
    // How many of the sent values have arrived: the first one with this text,
    // and the ones before it.
    const arrived = sentKeys.indexOf(valueKey) + 1
    if (seen.resetKey === resetKey && arrived > 0) {
      // The text of the last one settles them all where writes that follow
      // each other closely are stored as one, as they often are. State that
      // stores every write on its own still brings back the ones sent after
      // the first one with that text (a corrected typo: a, ab, a). Those stay
      // for as long as that would take, so they don't replace what was typed
      // since.
      const rest =
        sentKeys.at(-1) === valueKey
          ? inFlight.slice(arrived).map((sent) => ({ ...sent, late: true }))
          : inFlight.slice(arrived)
      // One sent in the same instant as the one that arrived came with it.
      const next = rest.findIndex((sent) => !sent.late || sent.gap > 0)
      setInFlight(next < 0 ? [] : rest.slice(next))
    } else {
      setInFlight([])
      setDraft(value)
      if (seen.valueKey !== valueKey) onExternalChange?.(value, false)
    }
  } else if (doubted && doubted === overdue) {
    // Not brought back in time: those writes were stored as one.
    const rest = inFlight.filter((sent) => !sent.late)
    setInFlight(rest)
    // The state stopped at text that passed for one of them, and nothing else
    // is on its way: that text was set from outside.
    if (rest.length === 0 && sentKeys.at(-1) !== valueKey) {
      setDraft(value)
      onExternalChange?.(value, false)
    }
  }

  // State that stores every write on its own brings one back about as long
  // after the one before it as it was sent after it. State that changes in the
  // render in which that time is up is read first, above.
  React.useEffect(() => {
    if (!doubted) return
    const id = setTimeout(() => setOverdue(doubted), doubted.gap + ECHO_GRACE)
    return () => clearTimeout(id)
  }, [doubted])

  // Where the table state is heading: the last value sent, else its own.
  const settledKey = sentKeys.at(-1) ?? valueKey
  const draftKey = keyOf(draft)

  // Text typed and deleted again can be stored as one write that changes
  // nothing, so no echo ever comes. What is left would pass a later change
  // from outside off as one.
  const awaitsNothing =
    !doubted && inFlight.length > 0 && settledKey === valueKey
  React.useEffect(() => {
    if (!awaitsNothing) return
    const id = setTimeout(() => setInFlight([]), ECHO_GRACE)
    return () => clearTimeout(id)
  }, [awaitsNothing, inFlight])

  // The owner of controlled state can refuse or shorten what was typed. Late
  // state looks the same for a while, so the text stays while the user is in
  // the field, and gives way to the state some time after they left it.
  const [isLeft, setIsLeft] = React.useState(false)
  const isUnanswered = isLeft && inFlight.length > 0 && settledKey !== valueKey
  React.useEffect(() => {
    if (!isUnanswered) return
    const id = setTimeout(() => {
      setInFlight([])
      setDraft(value)
    }, ECHO_GRACE)
    return () => clearTimeout(id)
    // `value` belongs to the render that set its key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isUnanswered, inFlight, valueKey])

  // The draft and where the state is heading, also between an event and the
  // render it leads to.
  const latest = React.useRef({ draft, settledKey })
  const isSending = React.useRef(false)

  const show = (next: T) => {
    latest.current.draft = next
    setDraft(next)
    setIsLeft(false)
  }

  // When the last value went on its way.
  const sentAt = React.useRef(0)
  const track = (next: T) => {
    const now = Date.now()
    const gap = now - sentAt.current
    sentAt.current = now
    setInFlight((prev) => [...prev.slice(-19), { value: next, gap }])
  }

  const send = (next: T) => {
    const nextKey = keyOf(next)
    if (nextKey === latest.current.settledKey) return
    latest.current.settledKey = nextKey
    track(next)
    isSending.current = true
    try {
      commit(next)
    } finally {
      isSending.current = false
    }
  }

  const flush = () => {
    setIsLeft(true)
    // Changed from outside since this render: that wins, as it does above.
    const currentKey = keyOf(read(table.getState()))
    if (currentKey !== valueKey && !sentKeys.includes(currentKey)) return
    send(latest.current.draft)
  }

  // Something else changes the filters while text of this field is still on
  // its way. Whether the change is about this filter shows in what it does to
  // a state that has the text already.
  const onRequest: FilterRequest = (slice, updater) => {
    const { draft: shown, settledKey: headingFor } = latest.current
    const shownKey = keyOf(shown)
    const isSettled =
      inFlight.length === 0 && shownKey === valueKey && headingFor === valueKey
    if (isSending.current || isSettled) return
    const state = write(table.getState(), shown)
    const next = read({
      ...state,
      [slice]: functionalUpdate(updater, state[slice]),
    })
    if (keyOf(next) === shownKey) return
    latest.current.settledKey = keyOf(next)
    track(next)
    show(next)
    onExternalChange?.(next, true)
  }

  const handlers = React.useRef({ flush, onRequest })
  React.useLayoutEffect(() => {
    latest.current = { draft, settledKey }
    handlers.current = { flush, onRequest }
  })

  // The table is a new handle on every render of its caller.
  const instance = toStableInstance(table)
  React.useLayoutEffect(() => {
    const listeners = requestListeners.get(instance) ?? new Set()
    requestListeners.set(instance, listeners)
    const listener: FilterRequest = (...request) =>
      handlers.current.onRequest(...request)
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
      // The field can go before the wait is over, and without a blur (a
      // popover closed with Escape).
      handlers.current.flush()
    }
  }, [instance])

  React.useEffect(() => {
    if (delay === undefined || draftKey === settledKey) return
    const id = setTimeout(() => send(draft), delay)
    return () => clearTimeout(id)
    // `draft` and `send` belong to the render that set the keys.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey, settledKey, delay])

  const commitNow = (next: T) => {
    show(next)
    send(next)
  }

  return {
    draft,
    change: delay === undefined ? commitNow : show,
    commitNow,
    flush,
  }
}
