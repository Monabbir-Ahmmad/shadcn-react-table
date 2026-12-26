"use client"
"use no memo"

import type { RowData } from "@tanstack/react-table"
import * as React from "react"

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@workspace/ui/components/context-menu"

import type { DataTableInstance } from "../../core/types"
import { getColumnLabel } from "../../helpers/column-label"
import { getCellEditState } from "../../helpers/is-column-editable"
import { stopPropagation } from "../../helpers/stop-propagation"
import { ClickToCopy, copyText } from "../body/click-to-copy"
import { DataTableEditField } from "./data-table-edit-field"
import type { DataTableCell } from "../../core/table-types"
import { dt } from "../../core/internal"
import { getUiState } from "../../core/ui-state"
import { ALIGN_CELL } from "../../core/constants"
import { getSlotProps } from "../../helpers/slot-props"
import { getEditSelectOptions } from "../../helpers/edit-select-options"
import { saveRowDraft } from "./row-draft"

/**
 * Resolves a leaf data cell's interactive content: an inline editor when this
 * cell/row is being edited (cell/row/table modes), otherwise the value wrapped
 * with click-to-copy, click-to-edit (cell mode), and/or a cell-actions context
 * menu as configured. `fallback` is the normal rendered value.
 */
export function DataTableBodyCellContent<TData extends RowData>({
  cell,
  table,
  fallback,
}: {
  cell: DataTableCell<TData, unknown>
  table: DataTableInstance<TData>
  fallback: React.ReactNode
}) {
  const cn = dt(table)
  const { row, column } = cell
  // The body uses the same rule to decide which cells a span may cover.
  const { editable, isEditing } = getCellEditState(cell, table)
  const mode = cn.editDisplayMode

  if (isEditing) {
    const renderEditCell = column.columnDef.meta?.renderEditCell
    if (renderEditCell) {
      return renderEditCell({ cell, row, column, table })
    }
    return mode === "row" ? (
      <RowDraftEditor cell={cell} table={table} />
    ) : (
      <LocalDraftEditor
        cell={cell}
        table={table}
        exitOnCommit={mode === "cell"}
      />
    )
  }

  let node: React.ReactNode = fallback

  const copyOption =
    column.columnDef.meta?.enableClickToCopy ?? cn.enableClickToCopy
  const copyMode =
    typeof copyOption === "function" ? copyOption(cell) : copyOption
  if (copyMode === true) {
    node = (
      <ClickToCopy
        value={String(cell.getValue() ?? "")}
        copyLabel={cn.localization.copy}
        copiedLabel={cn.localization.copied}
      >
        {node}
      </ClickToCopy>
    )
  } else if (editable && mode === "cell") {
    node = (
      <button
        type="button"
        onClick={(event) => {
          stopPropagation(event)
          cn.setEditingCell({ rowId: row.id, columnId: column.id })
        }}
        onDoubleClick={stopPropagation}
        // Aligned like the cell: a button would center or start its text.
        className={`-mx-1 w-full rounded-sm px-1 ${ALIGN_CELL[column.columnDef.meta?.align ?? "left"]} transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/40`}
      >
        {node}
      </button>
    )
  }

  const cellActions =
    typeof cn.enableCellActions === "function"
      ? cn.enableCellActions(cell)
      : cn.enableCellActions
  // Copy shows in the menu when copying is on; Edit when the cell can start
  // editing (table mode is always editing).
  const menuCopy = copyMode === "context-menu" || (cellActions && !!copyMode)
  const menuEdit = cellActions && editable && mode !== "table"
  if (cn.renderCellActionMenuItems || menuCopy || menuEdit) {
    node = (
      <CellActionsMenu
        cell={cell}
        table={table}
        copy={menuCopy}
        edit={menuEdit}
      >
        {node}
      </CellActionsMenu>
    )
  }

  return node
}

/** The right-click menu on a cell: built-in Copy / Edit items, or the
 *  consumer's `renderCellActionMenuItems`. */
function CellActionsMenu<TData extends RowData>({
  cell,
  table,
  copy,
  edit,
  children,
}: {
  cell: DataTableCell<TData, unknown>
  table: DataTableInstance<TData>
  copy: boolean
  edit: boolean
  children: React.ReactNode
}) {
  const cn = dt(table)
  const { row, column } = cell
  // The context menu has no controlled `open`; remounting closes it.
  const [instance, setInstance] = React.useState(0)
  const closeMenu = () => setInstance((n) => n + 1)

  const internalMenuItems = (
    <>
      {copy && (
        <ContextMenuItem
          onClick={() => void copyText(String(cell.getValue() ?? ""))}
        >
          <cn.icons.copy />
          {cn.localization.copy}
        </ContextMenuItem>
      )}
      {edit && (
        <ContextMenuItem
          onClick={() =>
            cn.editDisplayMode === "cell"
              ? cn.setEditingCell({ rowId: row.id, columnId: column.id })
              : cn.beginRowEdit(row)
          }
        >
          <cn.icons.edit />
          {cn.localization.edit}
        </ContextMenuItem>
      )}
    </>
  )

  return (
    <ContextMenu key={instance}>
      <ContextMenuTrigger asChild>
        <span className="block">{children}</span>
      </ContextMenuTrigger>
      <ContextMenuContent
        aria-label={cn.localization.cellActions}
        onClick={stopPropagation}
        onDoubleClick={stopPropagation}
      >
        {cn.renderCellActionMenuItems
          ? cn.renderCellActionMenuItems({
              cell,
              row,
              table,
              internalMenuItems,
              closeMenu,
            })
          : internalMenuItems}
      </ContextMenuContent>
    </ContextMenu>
  )
}

/** Editor bound to the shared row draft (row/modal editing). */
function RowDraftEditor<TData extends RowData>({
  cell,
  table,
}: {
  cell: DataTableCell<TData, unknown>
  table: DataTableInstance<TData>
}) {
  const cn = dt(table)
  const { column } = cell
  const meta = column.columnDef.meta
  const value =
    column.id in cn.rowDraft ? cn.rowDraft[column.id] : cell.getValue()
  const error = meta?.validate?.(value)
  return (
    <DataTableEditField
      value={value}
      variant={meta?.editVariant}
      options={getEditSelectOptions(column, table, cell.row)}
      error={error}
      ariaLabel={getColumnLabel(column)}
      onChange={(next) => cn.setRowDraftValue(column.id, next)}
      // Enter saves the row, Escape leaves it as it was.
      onSubmit={() => saveRowDraft(table, cell.row)}
      onCancel={cn.cancelEditing}
      fieldProps={getSlotProps(
        table,
        "editField",
        { column, row: cell.row },
        meta?.slotProps?.editField
      )}
    />
  )
}

/** What the user typed in a cell and did not see back in the data yet. */
interface CellDraft {
  value: unknown
  /** The cell's value and record when this draft was saved, unset until
   *  then. */
  savedOver?: { value: unknown; original: unknown }
}

const MODIFIER_KEYS = ["Shift", "Control", "Alt", "Meta"]

/**
 * Runs an action at once, or, when a press of the pointer caused it, once that
 * press is over. Closing an editor makes its row lower. During a press that
 * would move what is under the pointer, and the click would miss it.
 */
function useAfterPress(enabled: boolean) {
  const isPressedRef = React.useRef(false)
  const waitingRef = React.useRef<(() => void) | null>(null)
  React.useEffect(() => {
    if (!enabled) return
    let timer: number | undefined
    const onStart = () => {
      window.clearTimeout(timer)
      isPressedRef.current = true
    }
    const finish = () => {
      window.clearTimeout(timer)
      isPressedRef.current = false
      const waiting = waitingRef.current
      waitingRef.current = null
      waiting?.()
    }
    const onEnd = () => {
      window.clearTimeout(timer)
      // The click follows the release within the same task.
      timer = window.setTimeout(finish)
    }
    // A release can go elsewhere: to a native dialog that the save opened, or
    // to another window. The press is over all the same once a key goes down,
    // the pointer moves with no button held, or the window loses the focus. A
    // key that was held before the press repeats during it, a modifier key can
    // go down late in a Shift, Ctrl or Cmd click, and the blur of any element
    // passes here too.
    const onLost = (event: Event) => {
      if (!isPressedRef.current) return
      const isOver =
        event.type === "keydown"
          ? !(event as KeyboardEvent).repeat &&
            !MODIFIER_KEYS.includes((event as KeyboardEvent).key)
          : event.type === "blur"
            ? event.target === event.currentTarget
            : (event as MouseEvent).buttons === 0
      if (isOver) finish()
    }
    // On a touch screen the mouse events, which move the focus, come after the
    // pointer events. A native menu or drag takes the release away.
    const starts = ["pointerdown", "mousedown"]
    const ends = ["pointerup", "mouseup", "pointercancel", "contextmenu"]
    const losses = ["keydown", "pointermove", "mousemove", "blur"]
    starts.forEach((type) => window.addEventListener(type, onStart, true))
    ends.forEach((type) => window.addEventListener(type, onEnd, true))
    losses.forEach((type) => window.addEventListener(type, onLost, true))
    return () => {
      starts.forEach((type) => window.removeEventListener(type, onStart, true))
      ends.forEach((type) => window.removeEventListener(type, onEnd, true))
      losses.forEach((type) => window.removeEventListener(type, onLost, true))
    }
  }, [enabled])
  return (action: () => void) => {
    if (isPressedRef.current) waitingRef.current = action
    else action()
  }
}

/**
 * Editor with local draft state (cell + table editing). It holds a draft only
 * for what the user typed: without one it shows the cell's current value, so
 * a table in table mode, whose editors stay mounted, follows its data.
 */
function LocalDraftEditor<TData extends RowData>({
  cell,
  table,
  exitOnCommit,
}: {
  cell: DataTableCell<TData, unknown>
  table: DataTableInstance<TData>
  exitOnCommit: boolean
}) {
  const cn = dt(table)
  const { row, column } = cell
  const meta = column.columnDef.meta
  const cellValue = cell.getValue()
  const [draft, setDraft] = React.useState<CellDraft | null>(null)
  // A saved draft stands in for the value until the data answers the save. New
  // data can answer with the same value (a refused save), or put another
  // record in this row (the next page, with index ids).
  if (
    draft?.savedOver &&
    (draft.savedOver.original !== row.original ||
      !Object.is(draft.savedOver.value, cellValue))
  ) {
    setDraft(null)
  }
  const value = draft ? draft.value : cellValue
  const error = meta?.validate?.(value)

  const afterPress = useAfterPress(exitOnCommit)
  // The press may have opened the editor of another cell by then.
  const exit = () => {
    const { editingCell } = getUiState(table)
    if (editingCell?.rowId === row.id && editingCell.columnId === column.id) {
      cn.setEditingCell(null)
    }
  }

  const commit = (next: unknown = value) => {
    if (meta?.validate?.(next)) return
    // `Object.is` for NaN, `===` for a typed "-0" over 0.
    if (next === cellValue || Object.is(next, cellValue)) {
      setDraft(null)
    } else {
      setDraft({
        value: next,
        savedOver: { value: cellValue, original: row.original },
      })
      cn.onEditingCellSave?.({ row, column, value: next, table })
    }
    if (exitOnCommit) afterPress(isSelect ? exitFromList : exit)
  }

  // A list that closes gives the focus back to its trigger, in a timeout of its
  // own. The editor goes after that, so the focus is in the cell for the grid
  // to keep.
  const exitFromList = () => window.setTimeout(() => window.setTimeout(exit))
  const isSelect = meta?.editVariant === "select"

  const cancel = () => {
    if (!exitOnCommit) return setDraft(null)
    // The draft's error message goes with it, which also moves the rows.
    afterPress(() => {
      setDraft(null)
      exit()
    })
  }

  // Leaving a text field saves it, but not a second time what Enter already
  // saved while the data has not answered yet. Enter itself does send it
  // again, to retry a save that failed.
  const leaveText = () => {
    if (!draft?.savedOver) commit()
  }
  // A select saves on pick, so leaving it saves nothing. In table mode it
  // stays as it is.
  const leaveSelect = exitOnCommit
    ? () => {
        setDraft(null)
        afterPress(exitFromList)
      }
    : undefined

  return (
    <DataTableEditField
      value={value}
      variant={meta?.editVariant}
      options={getEditSelectOptions(column, table, row)}
      error={error}
      ariaLabel={getColumnLabel(column)}
      autoFocus={exitOnCommit}
      onChange={(next) => setDraft({ value: next })}
      onCommit={commit}
      onLeave={isSelect ? leaveSelect : leaveText}
      onCancel={cancel}
      fieldProps={getSlotProps(
        table,
        "editField",
        { column, row },
        meta?.slotProps?.editField
      )}
    />
  )
}
