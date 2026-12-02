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
}: UseInfiniteScrollOptions): React.RefCallback<HTMLElement> {
  const [sentinel, setSentinel] = React.useState<HTMLElement | null>(null)

  // Read through a ref, so a new (inline) callback neither sets the observer
  // up again nor asks for a chunk by itself.
  const onLoadMoreRef = React.useRef(onLoadMore)
  React.useLayoutEffect(() => {
    onLoadMoreRef.current = onLoadMore
  })

  const canLoad = enabled && hasNextPage && !isFetchingNextPage

  React.useEffect(() => {
    if (!canLoad || !sentinel) return
    const observer = new IntersectionObserver(
      (entries) => {
        // The browser may batch several records (e.g. the initial "not
        // visible" plus a quick scroll's "visible"); the last is current.
        if (entries[entries.length - 1]?.isIntersecting) {
          onLoadMoreRef.current?.()
        }
      },
      {
        root: scrollRef.current ?? null,
        rootMargin: `0px 0px ${threshold}px 0px`,
      }
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [canLoad, threshold, scrollRef, sentinel])

  return setSentinel
}
