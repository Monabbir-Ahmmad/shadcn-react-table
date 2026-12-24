"use client"
"use no memo"

import * as React from "react"

export interface RowListOffsets {
  /** Where the virtualized rows start in the surface's scrolled content: below
   *  the header, a caption and the rows listed before them. */
  scrollMargin: number
  /** The height the sticky header and pinned rows cover at the top. */
  scrollPaddingStart: number
  /** The height the sticky footer and pinned rows cover at the bottom. */
  scrollPaddingEnd: number
}

const NO_OFFSETS: RowListOffsets = {
  scrollMargin: 0,
  scrollPaddingStart: 0,
  scrollPaddingEnd: 0,
}

/** The parts of the table that take room around its virtualized rows. */
function partsOf(table: HTMLTableElement) {
  const pinned = (side: "top" | "bottom") =>
    [...table.tBodies].find((body) => body.dataset.pinnedRows === side)
  // The rows listed before the virtualized ones (statically pinned rows, a
  // row being created), up to the first of those or the spacer before it.
  const before: HTMLTableRowElement[] = []
  let first: HTMLTableRowElement | undefined
  const list = [...table.tBodies].find((body) => !body.dataset.pinnedRows)
  for (const row of list?.rows ?? []) {
    if (row.matches("[data-index], [aria-hidden]")) {
      first = row
      break
    }
    before.push(row)
  }
  return {
    caption: table.caption,
    head: table.tHead,
    foot: table.tFoot,
    top: pinned("top"),
    bottom: pinned("bottom"),
    before,
    first,
  }
}

/** Where an element starts in the surface's scrolled content. Layout
 *  positions: an animation that moves or scales the table changes nothing. */
function topWithin(el: HTMLElement, surface: HTMLElement) {
  let top = 0
  let node: HTMLElement | null = el
  while (node && node !== surface && surface.contains(node)) {
    top += node.offsetTop
    node = node.offsetParent as HTMLElement | null
  }
  return top
}

/**
 * What the row virtualizer cannot know by itself: the rows share the scroll
 * surface with the header, the footer and the pinned rows, which take room
 * above them and stay over them. Measured when one of those parts comes, goes
 * or changes height and when the first rows are drawn, never on a scroll.
 */
export function useRowListOffsets({
  enabled,
  surfaceRef,
  tableRef,
  stickyHeader,
  stickyFooter,
}: {
  enabled: boolean
  surfaceRef: React.RefObject<HTMLElement | null>
  tableRef: React.RefObject<HTMLTableElement | null>
  stickyHeader: boolean
  stickyFooter: boolean
}): RowListOffsets {
  const [offsets, setOffsets] = React.useState(NO_OFFSETS)

  const measure = React.useCallback(() => {
    const surface = surfaceRef.current
    const table = tableRef.current
    // In a hidden table (an inactive tab) everything measures 0; it is
    // measured again when it is shown.
    if (!table || !surface?.offsetHeight) return
    const { head, foot, top, bottom, first } = partsOf(table)
    // Fixed while the table shows no rows to scroll to.
    const scrollMargin = first ? topWithin(first, surface) : null
    const scrollPaddingStart =
      ((stickyHeader && head?.offsetHeight) || 0) + (top?.offsetHeight ?? 0)
    const scrollPaddingEnd =
      ((stickyFooter && foot?.offsetHeight) || 0) + (bottom?.offsetHeight ?? 0)
    setOffsets((current) => {
      const next = {
        scrollMargin: scrollMargin ?? current.scrollMargin,
        scrollPaddingStart,
        scrollPaddingEnd,
      }
      return next.scrollMargin === current.scrollMargin &&
        next.scrollPaddingStart === current.scrollPaddingStart &&
        next.scrollPaddingEnd === current.scrollPaddingEnd
        ? current
        : next
    })
  }, [surfaceRef, tableRef, stickyHeader, stickyFooter])

  const watched = React.useRef<{
    parts: (Element | null | undefined)[]
    hasRows: boolean
    measure: () => void
    observer: ResizeObserver | null
  } | null>(null)

  // Every render, since a part may have come or gone; only then is anything
  // measured or observed again.
  React.useLayoutEffect(() => {
    const table = tableRef.current
    if (!enabled || !table) {
      watched.current?.observer?.disconnect()
      watched.current = null
      return
    }
    const { caption, head, foot, top, bottom, before, first } = partsOf(table)
    const parts = [caption, head, foot, top, bottom, ...before]
    // A hidden table draws no rows. They come after the other parts have
    // their height back, and only then is there a place to measure.
    const hasRows = !!first
    const previous = watched.current
    if (
      previous?.measure === measure &&
      previous.hasRows === hasRows &&
      previous.parts.length === parts.length &&
      previous.parts.every((part, index) => part === parts[index])
    ) {
      return
    }
    previous?.observer?.disconnect()
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure)
    for (const part of parts) if (part) observer?.observe(part)
    watched.current = { parts, hasRows, measure, observer }
    measure()
  })

  React.useLayoutEffect(
    () => () => {
      watched.current?.observer?.disconnect()
      watched.current = null
    },
    []
  )

  return enabled ? offsets : NO_OFFSETS
}
