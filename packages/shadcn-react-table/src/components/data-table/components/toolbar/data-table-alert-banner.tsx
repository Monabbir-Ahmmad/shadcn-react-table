"use client"
"use no memo"

import * as React from "react"

import type { RowData } from "@tanstack/react-table"

import { cn } from "@workspace/ui/lib/utils"

import type { DataTableCoreTable } from "../../core/table-types"
import type { DataTableInstance } from "../../core/types"
import { dt } from "../../core/internal"
import {
  isEditingOrCreating,
  MOTION_TIMING_CLASS,
  readMotionTokens,
  useAnimationsActive,
} from "../../core/motion"
import { selectionCounts } from "../../helpers/row-counts"
import { getSlotProps, mergeProps } from "../../helpers/slot-props"
import { usePresence } from "../../hooks/use-presence"
import { SelectAllCheckbox } from "../../injected-columns/selection-column"
import { ownLayoutPart } from "../region"

/**
 * The banner's count text while it shows (and, while it fades out, the last
 * one it showed), with the presence ref for its root and the ref of the
 * count's span (crossfaded when the text changes).
 */
function useSelectionBanner<TData extends RowData>(
  table: DataTableInstance<TData>,
  overlay: boolean
) {
  const { localization, enableRowSelection, enableAnimations } = dt(table)
  const { selected, total } = enableRowSelection
    ? selectionCounts(table)
    : { selected: 0, total: 0 }
  const text = selected > 0 ? localization.rowsSelected(selected, total) : null
  // Still while a cell or row is edited or created (read here, not
  // subscribed: it only matters when the selection changes).
  const editing = isEditingOrCreating(table.getState())
  const { present, ref } = usePresence<HTMLDivElement>(
    text !== null,
    useAnimationsActive(enableAnimations) && !editing,
    { overlay }
  )
  // The count it last showed, kept while it fades out.
  const [lastText, setLastText] = React.useState(text)
  if (text !== null && text !== lastText) setLastText(text)
  const shown = present ? (text ?? lastText) : null
  const countRef = React.useRef<HTMLSpanElement>(null)
  useCountCrossfade(countRef, shown)
  return { shown, ref, countRef }
}

/**
 * Clears the selection. The banner (with this button) goes with it, which would
 * drop focus to the page: focus moves to the header's select-all checkbox, or
 * the first row's checkbox when there is none (single selection).
 */
function clearSelection<TData extends RowData>(
  table: DataTableInstance<TData>
) {
  const { tableHeadRef, tableContainerRef } = dt(table).refs
  // `true`: to nothing, not to the selection the table started with.
  table.resetRowSelection(true)
  const target =
    tableHeadRef.current?.querySelector<HTMLElement>('[role="checkbox"]') ??
    tableContainerRef.current?.querySelector<HTMLElement>(
      'tbody [role="checkbox"]'
    )
  target?.focus()
}

/**
 * Selection alert banner shown between the toolbar and the table when any rows
 * are selected: a muted strip with the localized count and a Clear action.
 * It slides in, and fades out with the last count it showed before it goes
 * (see `usePresence`).
 */
export function DataTableAlertBannerContent<TData extends RowData>({
  table,
}: {
  table: DataTableInstance<TData>
}) {
  const { localization } = dt(table)
  const { shown, ref, countRef } = useSelectionBanner(table, false)

  if (shown === null) return null

  return (
    <div
      {...mergeProps(
        {
          ref,
          "data-slot": "data-table-alert-banner",
          className:
            "flex items-center justify-between gap-3 bg-muted px-3 py-2 text-xs font-medium text-muted-foreground",
          role: "status",
        } as React.ComponentProps<"div">,
        getSlotProps(table, "alertBanner", {})
      )}
    >
      {/* The box the old count's copy fades out in (see useCountCrossfade). */}
      <span className="relative">
        <span ref={countRef} data-slot="data-table-selected-count">
          {shown}
        </span>
      </span>
      <button
        type="button"
        onClick={() => clearSelection(table)}
        className="font-semibold text-foreground underline-offset-4 hover:underline"
      >
        {localization.clearSelection}
      </button>
    </div>
  )
}

/** The selection banner for your own layout. It follows the table state by
 *  itself (see `ownLayoutPart`). */
export const DataTableAlertBanner = ownLayoutPart(DataTableAlertBannerContent)

/** The header's last header-group row: the leaf column headers (not the
 *  filter row under them). */
function leafHeaderRow(head: HTMLElement) {
  const rows = head.querySelectorAll<HTMLElement>(
    ":scope > tr:not([data-filter-row])"
  )
  return rows[rows.length - 1] ?? null
}

/**
 * Where the leaf header row sits below `anchor`, and how tall it is, while
 * `active`: measured after each render and whenever the header resizes
 * (density, wrapped titles, grouped header rows).
 */
function useHeaderRowBox(
  headRef: React.RefObject<HTMLTableSectionElement | null>,
  anchorRef: React.RefObject<HTMLDivElement | null>,
  active: boolean
) {
  const [box, setBox] = React.useState<{
    top: number
    height: number
    /** How far the header's select-all checkbox sits from the row's start. */
    checkboxStart?: number
  }>()
  const measure = React.useCallback(() => {
    const head = headRef.current
    const anchor = anchorRef.current
    const row = head && leafHeaderRow(head)
    if (!row || !anchor) return
    const rowRect = row.getBoundingClientRect()
    const top = rowRect.top - anchor.getBoundingClientRect().top
    const height = rowRect.height
    // From the row's start, which horizontal scroll doesn't change (the
    // banner itself stays at the visible start).
    const checkbox = row.querySelector<HTMLElement>('[role="checkbox"]')
    const rtl = getComputedStyle(row).direction === "rtl"
    const cbRect = checkbox?.getBoundingClientRect()
    const checkboxStart = cbRect
      ? rtl
        ? rowRect.right - cbRect.right
        : cbRect.left - rowRect.left
      : undefined
    setBox((prev) =>
      prev &&
      Math.abs(prev.top - top) < 0.5 &&
      Math.abs(prev.height - height) < 0.5 &&
      prev.checkboxStart === checkboxStart
        ? prev
        : { top, height, checkboxStart }
    )
  }, [headRef, anchorRef])
  React.useLayoutEffect(() => {
    if (active) measure()
  })
  // Not a layout effect: with rows selected from the first render, the header
  // (after the banner) has no element yet when the banner's run.
  React.useEffect(() => {
    const head = headRef.current
    if (!active || !head) return
    measure()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(measure)
    observer.observe(head)
    return () => observer.disconnect()
  }, [active, headRef, measure])
  return box
}

/**
 * Whether focus is in the leaf header row (reached with Tab or the grid's
 * arrow keys): the banner over it then steps aside, so a focused header
 * control is never hidden behind it.
 */
function useHeaderRowFocus(
  headRef: React.RefObject<HTMLTableSectionElement | null>,
  active: boolean
) {
  const [focused, setFocused] = React.useState(false)
  React.useEffect(() => {
    const head = headRef.current
    if (!active || !head) return
    const inRow = (node: EventTarget | null) => {
      const row = leafHeaderRow(head)
      return !!row && node instanceof Node && row.contains(node)
    }
    const onFocusIn = (event: FocusEvent) => setFocused(inRow(event.target))
    const onFocusOut = (event: FocusEvent) =>
      setFocused(inRow(event.relatedTarget))
    setFocused(inRow(document.activeElement))
    head.addEventListener("focusin", onFocusIn)
    head.addEventListener("focusout", onFocusOut)
    return () => {
      head.removeEventListener("focusin", onFocusIn)
      head.removeEventListener("focusout", onFocusOut)
      setFocused(false)
    }
  }, [active, headRef])
  return focused
}

/**
 * The selection banner over the header row
 * (`positionToolbarAlertBanner: "head-overlay"`, as in Material React Table):
 * the select-all checkbox, the localized count and a Clear action lie over
 * the leaf header row while rows are selected, so the table never moves.
 *
 * Rendered first in the scroll surface, in a zero-height anchor that is
 * sticky to the surface's start edge (and to its top with a sticky header):
 * the banner spans the visible width on horizontal scroll and stays over the
 * sticky header on vertical scroll. It is layered above the header (z-30 over
 * the header's z-20) and placed at the leaf header row's measured offset and
 * height. It comes and goes with the same presence motion as the toolbar
 * banner; with nothing selected it is not rendered at all, so the header
 * takes every click. When a header control gets focus (Tab or the grid's
 * arrow keys), the banner fades aside until focus leaves the header row.
 */
export function DataTableHeadOverlayBanner<TData extends RowData>({
  table,
}: {
  table: DataTableInstance<TData>
}) {
  const {
    localization,
    enableStickyHeader,
    enableSelectAll,
    selectAllMode,
    refs,
  } = dt(table)
  const { shown, ref, countRef } = useSelectionBanner(table, true)
  const anchorRef = React.useRef<HTMLDivElement>(null)
  const box = useHeaderRowBox(refs.tableHeadRef, anchorRef, shown !== null)
  const headFocused = useHeaderRowFocus(refs.tableHeadRef, shown !== null)

  if (shown === null) return null

  const withSelectAll =
    enableSelectAll && table.options.enableMultiRowSelection !== false

  return (
    <div
      ref={anchorRef}
      data-slot="data-table-alert-banner-anchor"
      className={cn("sticky start-0 z-30 h-0", enableStickyHeader && "top-0")}
    >
      <div
        {...mergeProps(
          {
            ref,
            "data-slot": "data-table-alert-banner",
            "data-position": "head-overlay",
            "data-head-focused": headFocused || undefined,
            className: cn(
              "absolute inset-x-0 flex items-center gap-3 border-b bg-muted pe-3 text-xs font-medium text-muted-foreground transition-opacity",
              MOTION_TIMING_CLASS,
              !withSelectAll && "ps-3",
              headFocused && "pointer-events-none opacity-0"
            ),
            style: box
              ? { top: box.top, height: box.height }
              : { visibility: "hidden" },
            role: "status",
          } as React.ComponentProps<"div">,
          getSlotProps(table, "alertBanner", {})
        )}
      >
        {withSelectAll && (
          // Lined up over the header's own checkbox when the selection column
          // comes first (measured: cell padding differs between styles).
          <span
            className={cn(
              "flex shrink-0 items-center",
              box?.checkboxStart == null && "w-11 justify-center"
            )}
            style={
              box?.checkboxStart != null
                ? { paddingInlineStart: box.checkboxStart }
                : undefined
            }
          >
            <SelectAllCheckbox
              table={table as unknown as DataTableCoreTable<TData>}
              label={localization.selectAll}
              selectAllMode={selectAllMode}
            />
          </span>
        )}
        {/* The box the old count's copy fades out in (see useCountCrossfade). */}
        <span className="relative min-w-0 truncate">
          <span ref={countRef} data-slot="data-table-selected-count">
            {shown}
          </span>
        </span>
        <button
          type="button"
          onClick={() => clearSelection(table)}
          className="ms-auto shrink-0 font-semibold text-foreground underline-offset-4 hover:underline"
        >
          {localization.clearSelection}
        </button>
      </div>
    </div>
  )
}

/**
 * Crossfades the count when its text changes: the new text fades in while a
 * short-lived copy of the old one, laid over it in the same box, fades out
 * and is removed. Not when the banner first appears (from 0), and never
 * unless the table animates: the root's `[data-animations]` already folds in
 * `enableAnimations` and reduced motion, so reading it here needs no extra
 * prop or media-query subscription.
 */
function useCountCrossfade(
  ref: React.RefObject<HTMLSpanElement | null>,
  text: string | null
) {
  const prev = React.useRef(text)
  const copy = React.useRef<HTMLElement | null>(null)
  React.useLayoutEffect(() => {
    const before = prev.current
    prev.current = text
    const el = ref.current
    const box = el?.parentElement
    if (!el || !box || before === null || before === text) return
    const root = el.closest("[data-animations]")
    if (!root || typeof el.animate !== "function") return
    const { durationFast, ease } = readMotionTokens(root)
    copy.current?.remove()
    const old = document.createElement("span")
    old.textContent = before
    old.setAttribute("aria-hidden", "true")
    old.setAttribute("data-slot", "data-table-selected-count-previous")
    Object.assign(old.style, {
      position: "absolute",
      top: "0",
      insetInlineStart: "0",
      whiteSpace: "nowrap",
      pointerEvents: "none",
    })
    box.append(old)
    copy.current = old
    const remove = () => {
      old.remove()
      if (copy.current === old) copy.current = null
    }
    const timing = { duration: durationFast, easing: ease }
    el.animate([{ opacity: 0 }, { opacity: 1 }], timing)
    old
      .animate([{ opacity: 1 }, { opacity: 0 }], {
        ...timing,
        fill: "forwards",
      })
      .finished.then(remove, remove)
  }, [ref, text])
}
