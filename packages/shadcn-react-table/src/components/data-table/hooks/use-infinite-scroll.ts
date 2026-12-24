"use client"

import * as React from "react"

export interface UseInfiniteScrollOptions {
  /** Master switch. When false, no observer is created. */
  enabled: boolean
  /** Whether more rows exist to load. */
  hasNextPage: boolean
  /** Whether a load is currently in flight (blocks re-triggering). */
  isFetchingNextPage: boolean
  /** Called to request the next chunk, each time the sentinel is found near
   *  the viewport. Read when called, so it need not be stable. */
  onLoadMore?: () => void
  /** Distance in px from the bottom at which to prefetch. Default 200. */
  threshold?: number
  /** The scroll container the sentinel lives in (IntersectionObserver root). */
  scrollRef: React.RefObject<HTMLElement | null>
  /** How many rows are loaded. With `lastRow` it tells whether a load added
   *  rows; left out, every load counts as one that did. */
  rowCount?: number
  /** The last loaded row (it changes when a chunk replaces older rows). */
  lastRow?: unknown
}

/**
 * Fires `onLoadMore` when a bottom sentinel scrolls near the viewport, gated by
 * the controlled `hasNextPage` / `isFetchingNextPage` flags. Works whether or
 * not row virtualization is on, since the sentinel sits after the rendered
 * window.
 *
 * The observer lives only while a chunk can be asked for (more rows exist and
 * no fetch is in flight). A fetch that finishes sets up a new observer, and an
 * observer's first report is measured after the new rows are laid out: a chunk
 * that pushed the sentinel out of reach asks for nothing more, and one too
 * short to do so asks for the next chunk. A reading taken before the rows
 * landed is never reused.
 *
 * A load that added no rows (it failed, or came back empty) is not asked for
 * again while the sentinel just stays in reach, or a request that keeps
 * failing would repeat without end. The next one waits until the sentinel
 * leaves and comes back, or the rows or `hasNextPage` change.
 *
 * Returns a ref callback for the sentinel. The sentinel is held in state, so
 * each time it mounts (rows arriving after an empty render, or coming back
 * after a filter hid them all) the observer is set up again on the new node.
 * The observer itself stays in an effect: a child's ref attaches before its
 * parent's, so a ref callback would run before `scrollRef` is set.
 */
export function useInfiniteScroll({
  enabled,
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
  threshold = 200,
  scrollRef,
  rowCount,
  lastRow,
}: UseInfiniteScrollOptions): React.RefCallback<HTMLElement> {
  const [sentinel, setSentinel] = React.useState<HTMLElement | null>(null)

  // Read through a ref, so a new (inline) callback neither sets the observer
  // up again nor asks for a chunk by itself.
  const onLoadMoreRef = React.useRef(onLoadMore)
  React.useLayoutEffect(() => {
    onLoadMoreRef.current = onLoadMore
  })

  const rowsRef = React.useRef({ rowCount, lastRow })
  React.useLayoutEffect(() => {
    rowsRef.current = { rowCount, lastRow }
  }, [rowCount, lastRow])
  // The rows there were when a chunk was last asked for, until the sentinel
  // is seen out of reach.
  const askedAtRef = React.useRef<{
    rowCount: number | undefined
    lastRow: unknown
  } | null>(null)
  // The observer of a sentinel in reach that asks for nothing, because the
  // last load added no rows.
  const stalledRef = React.useRef<IntersectionObserver | null>(null)

  // A new sentinel, or pages to load again, start afresh.
  React.useEffect(() => {
    askedAtRef.current = null
  }, [sentinel, enabled, hasNextPage])

  const canLoad = enabled && hasNextPage && !isFetchingNextPage

  React.useEffect(() => {
    if (!canLoad || !sentinel) return
    const observer = new IntersectionObserver(
      (entries) => {
        stalledRef.current = null
        if (entries.some((entry) => !entry.isIntersecting)) {
          askedAtRef.current = null
        }
        // The browser may batch several records (e.g. the initial "not
        // visible" plus a quick scroll's "visible"); the last is current.
        if (!entries[entries.length - 1]?.isIntersecting) return
        const rows = rowsRef.current
        const askedAt = askedAtRef.current
        if (
          askedAt &&
          rows.rowCount !== undefined &&
          askedAt.rowCount === rows.rowCount &&
          Object.is(askedAt.lastRow, rows.lastRow)
        ) {
          stalledRef.current = observer
          return
        }
        askedAtRef.current = rows
        onLoadMoreRef.current?.()
      },
      {
        root: scrollRef.current ?? null,
        rootMargin: `0px 0px ${threshold}px 0px`,
      }
    )
    observer.observe(sentinel)
    return () => {
      observer.disconnect()
      stalledRef.current = null
    }
  }, [canLoad, threshold, scrollRef, sentinel])

  // Rows that change while the sentinel waits in reach (the app loaded them
  // itself): look again. An observer reports a newly watched node at once.
  React.useEffect(() => {
    const observer = stalledRef.current
    if (!observer || !sentinel) return
    observer.unobserve(sentinel)
    observer.observe(sentinel)
  }, [rowCount, lastRow, sentinel])

  return setSentinel
}
