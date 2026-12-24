"use client"

import * as React from "react"

/** How long filter fields wait for a pause in typing under `manualFiltering`,
 *  so each keystroke doesn't send a request. */
export const MANUAL_FILTER_DELAY = 300

type FilterText = string | number

// Compared as text: a consumer that stores numbers hands back 10 for "10".
const keyOf = (value: FilterText | readonly FilterText[]) =>
  JSON.stringify(Array.isArray(value) ? value.map(String) : String(value))

interface FilterDraftParams<T> {
  /** The filter's value in the table state. */
  value: T
  /** Puts a value in the table state. */
  commit: (value: T) => void
  /** Milliseconds without typing before a change is committed. Left out, each
   *  change is committed at once, in the event that made it. */
  delay?: number
  /** Changing it (the filter mode) drops whatever was typed for the old one. */
  resetKey?: string
  /** Called while rendering, when the value was changed from outside. */
  onExternalChange?: (value: T) => void
}

export interface FilterDraft<T> {
  /** What the field shows. */
  draft: T
  /** The user typed: shown at once, committed after `delay`. */
  change: (next: T) => void
  /** Shown and committed at once, whatever the `delay` (a clear button). */
  commitNow: (next: T) => void
  /** Commits what still waits for the `delay`, if anything. */
  flush: () => void
}

/**
 * The text of a filter field (the global search, a column filter) while it is
 * on its way to the table state. The field shows its own draft, so state that
 * is stored late or a delayed commit never takes back a keystroke. A value set
 * from outside wins over the draft.
 */
export function useFilterDraft<
  T extends FilterText | readonly [FilterText, FilterText],
>({
  value,
  commit,
  delay,
  resetKey,
  onExternalChange,
}: FilterDraftParams<T>): FilterDraft<T> {
  const [draft, setDraft] = React.useState(value)

  // Values this field committed that the table state has not reflected yet.
  // Controlled state that stores them late (router / async state) echoes them
  // back while the user types on; an echo must not replace the newer draft.
  const [inFlight, setInFlight] = React.useState<T[]>([])

  // Outside changes (a reset, controlled state) win over the draft. Adjusted
  // during render (React's "derive state from a prop change" pattern) rather
  // than in an effect, which lint forbids. While typing with a delay `value`
  // is unchanged, so the draft is kept.
  const valueKey = keyOf(value)
  const [seen, setSeen] = React.useState({ valueKey, resetKey })
  if (seen.valueKey !== valueKey || seen.resetKey !== resetKey) {
    setSeen({ valueKey, resetKey })
    const echo =
      seen.resetKey === resetKey
        ? inFlight.findIndex((sent) => keyOf(sent) === valueKey)
        : -1
    if (echo >= 0) {
      setInFlight(inFlight.slice(echo + 1))
    } else {
      setInFlight([])
      setDraft(value)
      if (seen.valueKey !== valueKey) onExternalChange?.(value)
    }
  }

  // Where the table state is heading: the last value sent, else its own.
  const settledKey = keyOf(inFlight.at(-1) ?? value)
  const draftKey = keyOf(draft)

  const send = (next: T) => {
    if (keyOf(next) === settledKey) return
    setInFlight((prev) => [...prev.slice(-19), next])
    commit(next)
  }

  React.useEffect(() => {
    if (delay === undefined || draftKey === settledKey) return
    const id = setTimeout(() => send(draft), delay)
    return () => clearTimeout(id)
    // `draft` and `send` belong to the render that set the keys.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey, settledKey, delay])

  const commitNow = (next: T) => {
    setDraft(next)
    send(next)
  }

  return {
    draft,
    change: delay === undefined ? commitNow : setDraft,
    commitNow,
    flush: () => send(draft),
  }
}
