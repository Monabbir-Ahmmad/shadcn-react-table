"use client"

import * as React from "react"

import { copyText } from "../components/body/click-to-copy"
import { isTextEntry, TEXT_ENTRY } from "../helpers/key-press"

const NAV_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Home",
  "End",
  "PageUp",
  "PageDown",
])

/**
 * Leaves out the hidden fields that a primitive keeps next to its control to
 * take part in a form: Base UI always renders one, Radix inside a `<form>`.
 * Both hide it from assistive technology. It is not a control of the cell, and
 * not an editor.
 */
const NOT_HIDDEN_FIELD = ':not([aria-hidden="true"]):not([type="hidden"])'

/** Controls a cell can hold (edit trigger, expand, copy, checkbox…). */
const FOCUSABLE = [
  "button",
  "a[href]",
  "input",
  "select",
  "textarea",
  '[tabindex]:not([tabindex="-1"])',
]
  .map((selector) => selector + NOT_HIDDEN_FIELD)
  .join(", ")

/** Asks the grid to restore focus and its tab stop after a row rendered on
 *  its own (provided by DataTable). */
export const GridSyncContext = React.createContext<(() => void) | null>(null)

/** An editor's field: its row keeps its controls in the Tab order. */
const EDITOR = [...TEXT_ENTRY, '[role="combobox"]']
  .map((selector) => selector + NOT_HIDDEN_FIELD)
  .join(", ")

/** Marks a cell control the grid took out of the Tab order, and keeps the
 *  `tabindex` it had. */
export const ROVING = "data-grid-roving"

/** Selects the controls of a cell, also once the grid took them out of the
 *  Tab order. */
const CONTROL = `${FOCUSABLE}, [${ROVING}]`

/**
 * Controls whose command is not a click: a menu or listbox button opens on a
 * key press or a pointer down, and a drag handle picks its row up on Space.
 * Enter on their cell moves the focus onto them instead of clicking them.
 */
const KEY_DRIVEN =
  '[aria-haspopup="menu"], [aria-haspopup="true"], [aria-haspopup="listbox"], [role="combobox"], [aria-roledescription]'

/** A drag handle that has picked its row or column up. */
export const DRAGGING = '[aria-roledescription][aria-pressed="true"]'

/** Selects a body cell. */
export const CELL = "[data-cell-row]"

/** Selects the grid element (the hook's `ref`), so a grid nested in it, such
 *  as one in a detail panel, keeps its own cells. */
const GRID_ROOT = '[data-slot="data-table-surface"]'

/** The button that opens and closes a tree row from its tree cell (the
 *  inline chevron). */
const TREE_TOGGLE = "[data-tree-toggle]"

/** Frames to wait for a scrolled-to cell to render before giving up. */
const MAX_FOCUS_FRAMES = 30

export interface GridCell {
  row: number
  col: number
}

export interface UseGridNavigationOptions<T extends HTMLElement> {
  enabled: boolean
  /** The grid element whose `[data-cell-row]` cells are navigated. */
  ref: React.RefObject<T | null>
  /** Number of navigable rows (display order: top, center, bottom). */
  rowCount: () => number
  /** Number of navigable columns (visible leaf columns). */
  colCount: () => number
  /** Brings a cell that is not rendered (virtualized) into view. */
  scrollToCell: (cell: GridCell) => void
  /** Right-to-left: ArrowLeft moves to the next column, ArrowRight back. */
  rtl?: boolean
  /** Whether a row of this grid is being dragged by the row itself. The keys
   *  then belong to the drag, whatever the focus is on. */
  isRowDragging?: () => boolean
}

// A cell that spans columns sits at its first column. `data-cell-span` holds
// how many columns it spans, all of them even when column virtualization
// renders only part of the span. The columns it covers have no cell of their
// own.
const columnCountOf = (cell: HTMLElement) => Number(cell.dataset.cellSpan ?? 1)

/** The grid position of a cell: its first column. */
const positionOf = (cell: HTMLElement): GridCell => ({
  row: Number(cell.dataset.cellRow),
  col: Number(cell.dataset.cellCol),
})

/** Whether a cell holds a grid position, as its first column or as one of
 *  the columns it spans. */
const containsPosition = (cell: HTMLElement, { row, col }: GridCell) => {
  const start = positionOf(cell)
  return (
    start.row === row &&
    col >= start.col &&
    col < start.col + columnCountOf(cell)
  )
}

/** Whether an element belongs to the grid of `root` and not to a grid nested
 *  in it. */
const ownedBy = (root: HTMLElement, el: Element) =>
  el.closest(GRID_ROOT) === root

/** The elements of the grid of `root` that match `selector`, leaving out
 *  those of a nested grid. */
const ownElements = (root: HTMLElement, selector: string) =>
  [...root.querySelectorAll<HTMLElement>(selector)].filter((el) =>
    ownedBy(root, el)
  )

/** The controls of a cell that can take the focus, in order, leaving out
 *  those of a grid nested in it. */
const controlsOf = (root: HTMLElement, cell: HTMLElement) =>
  [...cell.querySelectorAll<HTMLElement>(CONTROL)].filter(
    (control) => ownedBy(root, control) && !control.matches(":disabled")
  )

/** Puts a control the grid took out of the Tab order back in, as it was: a
 *  control that is no button (Base UI's checkbox) needs its own `tabindex`. */
const release = (control: HTMLElement) => {
  const tabIndex = control.getAttribute(ROVING)
  control.removeAttribute(ROVING)
  if (tabIndex) control.setAttribute("tabindex", tabIndex)
  else control.removeAttribute("tabindex")
}

// A column that another cell of the row spans is reached through that cell.
const findCell = (root: HTMLElement, target: GridCell) =>
  ownElements(root, `[data-cell-row="${target.row}"]`).find((cell) =>
    containsPosition(cell, target)
  ) ?? null

/**
 * Roving-tabindex keyboard navigation for body cells (MRT V3 parity). Cells
 * carry `data-cell-row` / `data-cell-col`; the grid is a single tab stop and
 * arrow keys / Home / End move focus between cells. Bounds come from the data,
 * not the DOM, so virtualized rows and columns are reachable: a target that is
 * not rendered is scrolled into view, then focused once it renders. Skipped
 * while focus is in an editable control so typing in a filter/edit field isn't
 * hijacked.
 */
export function useGridNavigation<T extends HTMLElement>({
  enabled,
  ref,
  rowCount,
  colCount,
  scrollToCell,
  rtl = false,
  isRowDragging,
}: UseGridNavigationOptions<T>) {
  const activeCellRef = React.useRef<GridCell>({ row: 0, col: 0 })
  const pendingFrameRef = React.useRef<number | null>(null)
  // The last element focused inside the grid (a cell or a control in one).
  const focusedRef = React.useRef<HTMLElement | null>(null)

  /** Makes a focused cell the active one, unless it spans the active column
   *  (a move up or down then keeps that column). */
  const activate = (cell: HTMLElement) => {
    if (!containsPosition(cell, activeCellRef.current)) {
      activeCellRef.current = positionOf(cell)
    }
  }

  // After every render, exactly one rendered cell is the tab stop: the active
  // cell when it is rendered, otherwise the first rendered cell.
  // After a render of the grid or of a row: restore focus that fell to the
  // page, and keep exactly one rendered cell as the tab stop. Rows render on
  // their own (see MemoRow), so they ask for this through `scheduleSync`.
  const sync = () => {
    const root = ref.current
    if (!root) return
    if (!enabled) {
      // Navigation off: the controls are Tab stops again.
      // Leave out the controls of a nested grid.
      ownElements(root, `[${ROVING}]`).forEach(release)
      return
    }
    // The focused element unmounted and focus fell to the page: an inline
    // editor closed, save/cancel buttons went away, the row was deleted, or it
    // scrolled out of a virtual window. Put focus back at the same cell
    // position (on its control when a control had it), or park it on the grid
    // so the keys keep working from the active cell.
    const focused = focusedRef.current
    if (
      focused &&
      !focused.isConnected &&
      (document.activeElement === document.body || !document.activeElement)
    ) {
      focusedRef.current = null
      const cell = findCell(root, activeCellRef.current)
      if (cell) {
        const inner = focused.matches("[data-cell-row]")
          ? null
          : controlsOf(root, cell)[0]
        ;(inner ?? cell).focus({ preventScroll: true })
      } else {
        root.focus({ preventScroll: true })
      }
    }
    // The active cell follows the focused cell when a render moved them apart
    // (a span removed, a column moved), except while a move waits for its cell
    // to render.
    const focusedCell = (
      document.activeElement as HTMLElement | null
    )?.closest<HTMLElement>(CELL)
    if (
      focusedCell &&
      ownedBy(root, focusedCell) &&
      pendingFrameRef.current == null
    ) {
      activate(focusedCell)
    }
    // Leave out the cells of a nested grid.
    const cells = ownElements(root, CELL)
    if (cells.length === 0) return
    const stop = findCell(root, activeCellRef.current) ?? cells[0]!
    // The cells of a row follow each other, so its editor is looked for once.
    let row: HTMLElement | null = null
    let isRowEditing = false
    for (const cell of cells) {
      cell.tabIndex = cell === stop ? 0 : -1
      if (cell.parentElement !== row) {
        row = cell.parentElement
        isRowEditing = !!row?.querySelector(EDITOR)
      }
      // The grid is one Tab stop: the controls in its cells (checkboxes, row
      // buttons, links) are reached with the arrow keys and Enter/F2, not Tab.
      // A row being edited keeps Tab between its fields and Save/Cancel, which
      // can be the elements of the buttons that were there before.
      if (isRowEditing) {
        cell.querySelectorAll<HTMLElement>(`[${ROVING}]`).forEach(release)
        continue
      }
      for (const control of cell.querySelectorAll<HTMLElement>(FOCUSABLE)) {
        if (control.hasAttribute(ROVING)) continue
        control.setAttribute(ROVING, control.getAttribute("tabindex") ?? "")
        control.tabIndex = -1
      }
    }
  }
  React.useLayoutEffect(sync)

  // One sync per commit, however many rows rendered in it; microtasks run
  // before the browser paints.
  const syncRef = React.useRef(sync)
  const pendingSyncRef = React.useRef(false)
  React.useLayoutEffect(() => {
    syncRef.current = sync
  })
  const [scheduleSync] = React.useState(() => () => {
    if (pendingSyncRef.current) return
    pendingSyncRef.current = true
    queueMicrotask(() => {
      pendingSyncRef.current = false
      syncRef.current()
    })
  })

  React.useEffect(
    () => () => {
      if (pendingFrameRef.current != null)
        cancelAnimationFrame(pendingFrameRef.current)
    },
    []
  )

  const focusCell = (root: HTMLElement, el: HTMLElement) => {
    // Leave out the cells of a nested grid.
    for (const cell of ownElements(root, CELL)) cell.tabIndex = -1
    el.tabIndex = 0
    el.focus()
  }

  const moveTo = (root: HTMLElement, target: GridCell) => {
    activeCellRef.current = target
    if (pendingFrameRef.current != null)
      cancelAnimationFrame(pendingFrameRef.current)
    pendingFrameRef.current = null

    const el = findCell(root, target)
    if (el) {
      focusCell(root, el)
      return
    }
    // Virtualized: scroll the target into view, then focus it once rendered.
    scrollToCell(target)
    let frames = 0
    const tryFocus = () => {
      pendingFrameRef.current = null
      const rendered = findCell(root, target)
      if (rendered) {
        if (activeCellRef.current === target) focusCell(root, rendered)
        return
      }
      if (++frames < MAX_FOCUS_FRAMES)
        pendingFrameRef.current = requestAnimationFrame(tryFocus)
    }
    pendingFrameRef.current = requestAnimationFrame(tryFocus)
  }

  /** Enter / F2 / Ctrl+C on a focused cell (not on a control inside it). */
  const onCellCommand = (
    event: React.KeyboardEvent<T>,
    root: HTMLElement,
    cell: HTMLElement
  ) => {
    if (event.key === "Enter" || event.key === "F2") {
      // The tree chevron is the cell's control only when it has no other.
      const allControls = controlsOf(root, cell)
      const otherControls = allControls.filter(
        (candidate) => !candidate.matches(TREE_TOGGLE)
      )
      const controls = otherControls.length > 0 ? otherControls : allControls
      const control = controls[0]
      if (!control) return
      event.preventDefault()
      // The only control of a cell is pressed: open its editor, toggle,
      // follow a link. The focus moves into the cell instead when a press
      // would not do: onto a field, onto a control that acts on a key (a menu
      // button, a drag handle), or onto the first of several controls, which
      // Tab then moves between (see `onControlKey`).
      const press =
        controls.length === 1 &&
        !isTextEntry(control) &&
        !control.matches(KEY_DRIVEN)
      if (press) control.click()
      else control.focus()
      return
    }
    const isCopy =
      (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "c"
    if (isCopy && !window.getSelection()?.toString()) {
      event.preventDefault()
      void copyText(cell.textContent?.trim() ?? "")
    }
  }

  /**
   * Tab / Shift+Tab / Escape on a control the grid took out of the Tab order
   * (the focus was moved into its cell with Enter or F2, or by a click). Tab
   * moves between the controls of the cell; past the first one, and with
   * Escape, the focus goes back to the cell. Tab on the last control leaves
   * the grid, as it does from a cell.
   */
  const onControlKey = (
    event: React.KeyboardEvent<T>,
    root: HTMLElement,
    control: HTMLElement
  ) => {
    const isTab = event.key === "Tab"
    if (!isTab && event.key !== "Escape") return
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const cell = control.closest<HTMLElement>(CELL)
    if (!cell || !ownedBy(root, cell)) return
    const controls = controlsOf(root, cell)
    const index = controls.findIndex((el) => el.contains(control))
    if (index < 0) return
    const next =
      isTab && !event.shiftKey ? controls[index + 1] : controls[index - 1]
    if (isTab && next) {
      event.preventDefault()
      next.focus()
    } else if (!isTab || event.shiftKey) {
      event.preventDefault()
      focusCell(root, cell)
    }
  }

  const onKeyDown = (event: React.KeyboardEvent<T>) => {
    if (!enabled) return
    const root = ref.current
    if (!root) return
    // A control keeps the keys it handled: the down arrow that opens a menu
    // button, the Escape that closes a popup.
    if (event.defaultPrevented) return

    const active = document.activeElement as HTMLElement | null
    if (active && isTextEntry(active)) return
    // A drag handle that picked its row up keeps every key: the keyboard
    // sensor moves the row with the arrows and listens after the grid.
    if (active?.closest(DRAGGING)) return
    // So does a row dragged by itself, with the keyboard, the mouse or a
    // touch, while the focus is in the row or on another cell.
    if (isRowDragging?.()) return

    if (!NAV_KEYS.has(event.key)) {
      // Ignore a cell of a nested grid.
      if (active?.matches(CELL)) {
        if (ownedBy(root, active)) onCellCommand(event, root, active)
      } else if (active?.closest(`[${ROVING}]`)) {
        onControlKey(event, root, active)
      }
      return
    }
    // With a modifier the keys are shortcuts of the browser or the system:
    // Alt+Left (Cmd+Left on macOS) goes back a page. Only Ctrl+Home and
    // Ctrl+End are the grid's.
    const isEdgeKey = event.key === "Home" || event.key === "End"
    if (event.altKey || event.metaKey || (event.ctrlKey && !isEdgeKey)) return

    // Focus is on a cell, or parked on the grid itself (see above).
    // A cell of a nested grid is moved from by that grid.
    const closest = active?.closest<HTMLElement>(CELL)
    const current = closest && ownedBy(root, closest) ? closest : null
    let from: GridCell
    if (current) {
      // A move up or down from a spanning cell keeps the column it was
      // entered from, as a spreadsheet does over merged cells.
      from = containsPosition(current, activeCellRef.current)
        ? activeCellRef.current
        : positionOf(current)
    } else if (active === root) {
      from = activeCellRef.current
    } else return

    const maxRow = rowCount() - 1
    const maxCol = colCount() - 1
    if (maxRow < 0 || maxCol < 0) return

    // Like the keys of a WAI-ARIA treegrid, the arrow keys open and close a
    // tree row from its tree cell: forward opens a closed row, and back closes
    // an open one. Otherwise they move the focus. Only from the cell itself
    // or its chevron: from another control of the cell (a link of a custom
    // `cell`) the arrows move the focus, as from any other cell.
    const sideways = event.key === "ArrowRight" || event.key === "ArrowLeft"
    const toggle =
      sideways &&
      !event.shiftKey &&
      current &&
      (active === current || active?.matches(TREE_TOGGLE)) &&
      controlsOf(root, current).find((control) => control.matches(TREE_TOGGLE))
    if (toggle) {
      const forward = (event.key === "ArrowRight") !== rtl
      if (forward !== (toggle.getAttribute("aria-expanded") === "true")) {
        event.preventDefault()
        toggle.click()
        return
      }
    }

    let { row, col } = from
    // The first and last columns of the current cell, or of the cell at the
    // active position when focus is parked on the grid.
    const at = current ?? findCell(root, from)
    const firstCol = at ? positionOf(at).col : col
    const lastCol = at ? firstCol + columnCountOf(at) - 1 : col

    switch (event.key) {
      case "ArrowUp":
        row = Math.max(0, row - 1)
        break
      case "ArrowDown":
        row = Math.min(maxRow, row + 1)
        break
      case "PageUp":
      case "PageDown": {
        // About one screen of rows: the visible height over a row's height.
        const rowHeight = current?.offsetHeight || 40
        const step = Math.max(1, Math.floor(root.clientHeight / rowHeight) - 1)
        row =
          event.key === "PageDown"
            ? Math.min(maxRow, row + step)
            : Math.max(0, row - step)
        break
      }
      case "ArrowLeft":
      case "ArrowRight":
        // Columns run right to left in RTL, so the arrows swap meaning.
        // Step past the columns that the current cell spans.
        if ((event.key === "ArrowRight") !== rtl) {
          col = Math.min(maxCol, lastCol + 1)
        } else {
          col = Math.max(0, firstCol - 1)
        }
        break
      case "Home":
        col = 0
        if (event.ctrlKey) row = 0
        break
      case "End":
        col = maxCol
        if (event.ctrlKey) row = maxRow
        break
    }

    // A key that stays in the current cell moves nothing, also over the
    // columns it spans. Home and End still pick the column that a move up or
    // down then keeps, and the page does not scroll.
    if (current && containsPosition(current, { row, col })) {
      if (isEdgeKey) {
        activeCellRef.current = { row, col }
        event.preventDefault()
      }
      return
    }
    event.preventDefault()
    moveTo(root, { row, col })
  }

  /** Keeps the active cell in sync when a cell is focused by click or Tab. */
  const onFocus = (event: React.FocusEvent<T>) => {
    if (!enabled) return
    const cell = (event.target as HTMLElement).closest<HTMLElement>(CELL)
    // Ignore a cell of a nested grid.
    const root = ref.current
    if (!cell || !root || !ownedBy(root, cell)) return
    focusedRef.current = event.target as HTMLElement
    // A spanning cell keeps the column it was entered for.
    activate(cell)
  }

  /** Forgets the focused element once focus moves out of the grid, so a
   *  later unmount there does not pull focus back in. */
  const onBlur = (event: React.FocusEvent<T>) => {
    const root = ref.current
    const next = event.relatedTarget as Node | null
    const target = event.target as Node
    if (target.isConnected && root && (!next || !root.contains(next))) {
      focusedRef.current = null
    }
  }

  return { onKeyDown, onFocus, onBlur, activeCellRef, scheduleSync }
}
