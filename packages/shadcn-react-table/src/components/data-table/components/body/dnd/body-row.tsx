"use client"
"use no memo"

import * as React from "react"
import type { RowData } from "@tanstack/react-table"
import { useSortable } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"

import { TableRow } from "@workspace/ui/components/table"
import { cn } from "@workspace/ui/lib/utils"

import { TEXT_ENTRY } from "../../../helpers/key-press"
import { mergeProps } from "../../../helpers/slot-props"

import { BODY_ROW_CLASS } from "../../../core/constants"
import { RowDragContext } from "../../../injected-columns/injected-columns"
import { DndKeyContext, useDndId } from "../../../core/dnd-scope"
import { dt } from "../../../core/internal"
import { getReducedMotion } from "../../../core/motion"
import type { DataTableRow } from "../../../core/table-types"
import type { DataTableInstance } from "../../../core/types"
import { getUiState } from "../../../core/ui-state"
import { DRAG_FROM_ROW } from "../../../hooks/use-table-sensors"

// The controls of a row that keep their own press (the grid's roving
// controls included), and the content that a cell keeps out of the drag
// (`data-no-row-drag`, such as text to select). A cell itself is not a
// control.
const ROW_CONTROL_SELECTOR = [
  "button",
  "a",
  ...TEXT_ENTRY,
  "label",
  "summary",
  '[role="button"]',
  '[role="checkbox"]',
  '[role="switch"]',
  '[role="link"]',
  '[role="menuitem"]',
  '[role="combobox"]',
  "[data-grid-roving]",
  '[tabindex]:not([tabindex="-1"]):not([data-cell-row])',
  "[data-no-row-drag]",
].join(", ")

// Tints the row that a dragged row is over, when it may be dropped there,
// like the other row states (see BODY_ROW_CLASS).
const DROP_TARGET_CLASS =
  "data-[drop-target=allowed]:[--row-tint:color-mix(in_oklab,var(--primary)_15%,transparent)]!"

/**
 * In row mode, a press anywhere on the row starts the drag, except on a
 * control of the row (a button, a link, a field) or on content marked
 * `data-no-row-drag`: those keep their own press. A press inside a portal of
 * the row, such as an open menu, is ignored too: React sends it up to the
 * row, but the page does not. From the keyboard, Space on a focused cell
 * starts the drag. Enter does not, because it runs the cell's own command.
 */
function shouldStartRowDrag(event: React.SyntheticEvent<HTMLTableRowElement>) {
  const target = event.target as Element
  // Skip a press in a portal of the row, or in a table nested in one of its
  // cells.
  if (target.closest("tr") !== event.currentTarget) return false
  if (event.type === "keydown") {
    const key = event.nativeEvent as KeyboardEvent
    // Shift+Space and Ctrl+Space select a row or column in a spreadsheet;
    // only a plain Space picks the row up.
    return (
      target.matches("[data-cell-row]") &&
      key.code === "Space" &&
      !key.altKey &&
      !key.ctrlKey &&
      !key.metaKey &&
      !key.shiftKey
    )
  }
  // A control that wraps the whole row is not a control of the row, and the
  // row itself may be focusable.
  const control = target.closest(ROW_CONTROL_SELECTOR)
  return (
    !control ||
    control === event.currentTarget ||
    !event.currentTarget.contains(control)
  )
}

type RowElementProps = Omit<React.ComponentProps<"tr">, "draggable">

interface RowDragProps<TData extends RowData> {
  row: DataTableRow<TData>
  draggable: boolean
  /** When false, the row cannot be dragged and has no handle, but it is
   *  still a drop target. */
  canDrag?: boolean
  /** A press on the row starts the drag (there is no handle column). */
  dragFromRow?: boolean
  /** Whether the dragged row, then the target row, given by id, may be
   *  dropped (`canDropRow`). When it is not set, every row may. */
  canDropOn?: (draggedRowId: string, targetRowId: string) => boolean
  /** Whether the table's rows were sortable before this row was shown (see
   *  {@link useRowsWereSortable}). Read when the row mounts. */
  rowsWereSortable?: boolean
}

/** The `<tr>` of a body row, with the selected-row accent. `dnd` holds what
 *  dragging adds to it; a row that takes no part in dragging has none. */
function renderRowElement<TData extends RowData>(
  row: DataTableRow<TData>,
  { children, className, onClick, onDoubleClick, ...rest }: RowElementProps,
  dnd?: RowElementProps
) {
  return (
    <TableRow
      {...mergeProps(
        {
          ...dnd,
          "data-state": row.getIsSelected() ? "selected" : undefined,
          className: cn(
            BODY_ROW_CLASS,
            (onClick || onDoubleClick) && "cursor-pointer",
            dnd?.className
          ),
        } as React.ComponentProps<"tr">,
        { ...rest, onClick, onDoubleClick, className }
      )}
    >
      {children}
    </TableRow>
  )
}

/** Whether the rows of a table are to be sortable now. */
function useWantsSortableRows<TData extends RowData>(
  table: DataTableInstance<TData>
) {
  const tableKey = React.useContext(DndKeyContext)
  const {
    enableRowOrdering,
    enableRowDragging,
    enableEditing,
    editDisplayMode,
  } = table.dataTable
  // Inside a DataTableDndProvider the rows are always drop targets: a table
  // that drags no rows of its own still takes those of the others, and
  // reports the row they land on.
  const isSortable = enableRowOrdering || enableRowDragging || tableKey != null
  // The rows of a table whose cells are all editors (`editDisplayMode:
  // "table"`) are sortable as soon as it is one, before anything is typed.
  return !!(isSortable || (enableEditing && editDisplayMode === "table"))
}

/**
 * Whether the rows of a table have been sortable since its body was shown.
 * The table remembers it, not each row: a row that is first shown while
 * dragging is off (another page, a filter, new data, a scrolled window) then
 * starts out sortable like the rows around it, and is not mounted again when
 * dragging comes back. A table that never drags rows never sets it.
 */
export function useRowsWereSortable<TData extends RowData>(
  table: DataTableInstance<TData>
) {
  const wantsSortable = useWantsSortableRows(table)
  const [wereSortable, setWereSortable] = React.useState(wantsSortable)
  if (wantsSortable && !wereSortable) setWereSortable(true)
  return wereSortable
}

/**
 * Body row. It takes part in dragging only when the table drags rows: each
 * sortable row registers itself with dnd-kit and renders again at every step
 * of any drag in the table, a column's too, which adds up over many rows.
 */
export function DataTableBodyRow<TData extends RowData>({
  row,
  isExpanded,
  draggable,
  canDrag = true,
  dragFromRow = false,
  canDropOn,
  rowsWereSortable = false,
  ...rowProps
}: RowElementProps & RowDragProps<TData> & { isExpanded: boolean }) {
  const table = row.table as unknown as DataTableInstance<TData>
  const { editingCell, editingRowId } = getUiState(table)
  // Turning dragging on mounts the row again, which would drop what is typed
  // in an open editor. So a row waits until its edit is over. Turning dragging
  // off changes nothing: a row that was sortable stays so, only disabled, and
  // a row that is first shown after that starts out the same way.
  const wantsSortable = useWantsSortableRows(table)
  const [sortable, setSortable] = React.useState(
    wantsSortable || rowsWereSortable
  )
  const isEditing = editingCell?.rowId === row.id || editingRowId === row.id
  if (wantsSortable && !sortable && !isEditing) setSortable(true)
  // Where the focus was in the row before it was mounted again.
  const focusRef = React.useRef<RowFocus | null>(null)

  if (!sortable)
    return (
      <PlainBodyRow
        row={row}
        isExpanded={isExpanded}
        focusRef={focusRef}
        rowProps={rowProps}
      />
    )
  return (
    <SortableBodyRow
      row={row}
      draggable={draggable}
      canDrag={canDrag}
      dragFromRow={dragFromRow}
      canDropOn={canDropOn}
      focusRef={focusRef}
      rowProps={rowProps}
    />
  )
}

/** The focused element of a row: its cell by column, since the drag handles
 *  add one, and its place in the cell (-1 for the cell itself). */
interface RowFocus {
  columnId: string | undefined
  index: number
}

function getRowFocus(row: HTMLTableRowElement | null): RowFocus | null {
  const focused = document.activeElement
  if (!row?.contains(focused)) return null
  const cell = [...row.cells].find((c) => c.contains(focused))
  if (!cell) return null
  return {
    columnId: cell.dataset.columnId,
    index: [...cell.querySelectorAll("*")].indexOf(focused!),
  }
}

function restoreRowFocus(row: HTMLElement | null, focus: RowFocus) {
  const cell = [...((row as HTMLTableRowElement | null)?.cells ?? [])].find(
    (c) => c.dataset.columnId === focus.columnId
  )
  const element = cell?.querySelectorAll<HTMLElement>("*")[focus.index]
  element?.focus({ preventScroll: true })
  // The cell itself had the focus, or it now holds something else.
  if (!cell?.contains(document.activeElement)) {
    cell?.focus({ preventScroll: true })
  }
}

/** A row that takes no part in dragging. */
function PlainBodyRow<TData extends RowData>({
  row,
  isExpanded,
  focusRef,
  rowProps,
}: Pick<RowDragProps<TData>, "row"> & {
  isExpanded: boolean
  focusRef: React.RefObject<RowFocus | null>
  rowProps: RowElementProps
}) {
  const rowRef = React.useRef<HTMLTableRowElement>(null)
  // The cleanup of a layout effect runs while the row is still on the page and
  // has the focus.
  React.useLayoutEffect(
    () => () => {
      focusRef.current = getRowFocus(rowRef.current)
    },
    [focusRef]
  )
  // The tint of an expanded row comes and goes at once with what the row
  // opens, also in a table without animations; the other tints fade. A
  // sortable row gets the same from dnd-kit, which stops the transitions of
  // a row while the list around it changes.
  const wasExpanded = React.useRef(isExpanded)
  React.useLayoutEffect(() => {
    wasExpanded.current = isExpanded
  })
  // Read only to compare with the last drawn state.
  // eslint-disable-next-line react-hooks/refs
  const isToggled = wasExpanded.current !== isExpanded
  // The ref is handed to the row, not read during render.
  // eslint-disable-next-line react-hooks/refs
  return renderRowElement(row, rowProps, {
    ref: rowRef,
    style: isToggled ? { transition: "none" } : undefined,
  })
}

/**
 * A row that can be dragged or dropped on. Exposes its drag-handle props
 * through {@link RowDragContext} so the drag column's handle can activate it.
 */
function SortableBodyRow<TData extends RowData>({
  row,
  draggable,
  canDrag = true,
  dragFromRow = false,
  canDropOn,
  focusRef,
  rowProps,
}: RowDragProps<TData> & {
  focusRef: React.RefObject<RowFocus | null>
  rowProps: RowElementProps
}) {
  const tableKey = React.useContext(DndKeyContext)
  const dndId = useDndId()
  const {
    attributes,
    listeners,
    node,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
    isOver,
    active,
  } = useSortable({
    id: dndId("row", row.id),
    // Without animations the other rows make room at once.
    transition:
      dt(row.table as unknown as DataTableInstance<TData>).enableAnimations &&
      !getReducedMotion()
        ? undefined
        : null,
    // A row that cannot be dragged stays a drop target (in dnd-kit, a
    // boolean `disabled` only stops the drag). A group row is not a target:
    // its id is made up, it is not a row of the data. When rows are dragged by
    // themselves, neither is a pinned row (it is outside the sortable list).
    disabled: {
      draggable: !(draggable && canDrag),
      droppable: row.getIsGrouped() || (dragFromRow && !!row.getIsPinned()),
    },
    data: { type: "row", tableKey, rowId: row.id },
  })

  // The row was just mounted again to become sortable: put the focus back.
  React.useLayoutEffect(() => {
    if (focusRef.current) restoreRowFocus(node.current, focusRef.current)
    focusRef.current = null
  }, [focusRef, node])

  // In row mode the row gets the drag listeners, each one skipped for a press
  // that starts no drag. `listeners` is undefined when the row cannot be
  // dragged.
  const rowListeners = React.useMemo(
    () =>
      dragFromRow && listeners
        ? Object.fromEntries(
            Object.entries(listeners).map(([name, listener]) => [
              name,
              (event: React.SyntheticEvent<HTMLTableRowElement>) => {
                if (shouldStartRowDrag(event)) listener(event)
              },
            ])
          )
        : undefined,
    [dragFromRow, listeners]
  )

  // When a row of the same table is dragged over this one, whether it may be
  // dropped here.
  const dragged = active?.data.current as
    { type?: string; tableKey?: string | null; rowId?: string } | undefined
  const dropTarget =
    dragFromRow &&
    isOver &&
    !isDragging &&
    dragged?.type === "row" &&
    dragged.tableKey === tableKey &&
    dragged.rowId != null
      ? (canDropOn?.(dragged.rowId, row.id) ?? true)
        ? "allowed"
        : "refused"
      : undefined

  // Inside a DataTableDndProvider a floating preview follows the pointer, so
  // the dragged row stays in place, dimmed.
  // A row dragged by itself also stays in place, under its own preview.
  const previewed = isDragging && (tableKey != null || dragFromRow)
  const style: React.CSSProperties = {
    transform: previewed ? undefined : CSS.Transform.toString(transform),
    transition,
    position: isDragging ? "relative" : undefined,
    zIndex: isDragging ? 1 : undefined,
    opacity: previewed ? 0.5 : undefined,
  }

  const dragProps = React.useMemo(
    () => ({
      attributes: attributes as unknown as Record<string, unknown>,
      listeners: listeners as Record<string, unknown> | undefined,
      setActivatorNodeRef,
      // Hides the handle of a row that the function refuses. A pinned or
      // grouped row keeps its handle, which does nothing.
      canDrag,
    }),
    [attributes, listeners, setActivatorNodeRef, canDrag]
  )

  return (
    <RowDragContext.Provider value={dragProps}>
      {renderRowElement(row, rowProps, {
        ref: setNodeRef,
        style,
        "data-dragging": isDragging || undefined,
        // A row dragged by itself gets the drag listeners and its drop
        // target state. Its instructions for screen readers are on its
        // cells, which hold the focus (see RowDragDescriptionContext).
        ...rowListeners,
        [DRAG_FROM_ROW]: rowListeners ? "" : undefined,
        "data-drop-target": dropTarget,
        // A row dragged by itself shows a grab cursor and the drop target
        // tint.
        className: cn(
          rowListeners && "cursor-grab",
          dragFromRow && DROP_TARGET_CLASS
        ),
      } as RowElementProps)}
    </RowDragContext.Provider>
  )
}
