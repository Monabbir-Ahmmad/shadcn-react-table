import { cleanup, render, screen } from "@testing-library/react"
import * as React from "react"
import { userEvent } from "vitest/browser"
import { afterEach, describe, expect, it, vi } from "vitest"

import { DropdownMenuItem } from "@workspace/ui/components/dropdown-menu"

import { nextFrame } from "../../../../test/browser/pointer"
import { DataTable } from "../core/data-table"
import type { DataTableColumnDef } from "../core/table-types"
import type { UseDataTableOptions } from "../core/types"
import { useDataTable } from "../core/use-data-table"

afterEach(cleanup)

type Row = { id: string } & Record<string, string>

const makeColumns = (count: number): DataTableColumnDef<Row>[] =>
  Array.from({ length: count }, (_, i) => ({
    accessorKey: `c${i}`,
    header: `H${i}`,
    size: 120,
  }))

/** Rows `1..rowCount`; each cell reads `r{row}c{col}`. */
const makeRows = (rowCount: number, colCount: number): Row[] =>
  Array.from({ length: rowCount }, (_, r) => {
    const row: Row = { id: String(r + 1) }
    for (let c = 0; c < colCount; c++) row[`c${c}`] = `r${r + 1}c${c}`
    return row
  })

function Table({
  rowCount,
  colCount,
  ...options
}: Partial<UseDataTableOptions<Row>> & { rowCount: number; colCount: number }) {
  // Stable references: new data on every render would reset expansion.
  const [columns] = React.useState(() => makeColumns(colCount))
  const [data] = React.useState(() => makeRows(rowCount, colCount))
  const table = useDataTable<Row>({
    slotProps: { surface: { className: "max-h-[400px]" } },
    columns,
    data,
    getRowId: (row) => row.id,
    enablePagination: false,
    ...options,
  })
  return (
    <div style={{ width: 600 }}>
      <DataTable table={table} />
    </div>
  )
}

const surface = () =>
  document.querySelector<HTMLElement>('[data-slot="data-table-surface"]')!

const tabStops = () =>
  document.querySelectorAll('[data-cell-row][tabindex="0"]').length

const activeText = () => document.activeElement?.textContent ?? ""

function focusCell(text: string) {
  const cell = screen.getAllByText(text)[0]!.closest("td")!
  cell.focus()
  expect(document.activeElement).toBe(cell)
}

/** Polls once per frame; headless Chromium only renders when asked. */
const poll = <T,>(read: () => T) =>
  expect.poll(async () => {
    await nextFrame()
    return read()
  })

async function settle() {
  await nextFrame()
  await nextFrame()
}

describe("keyboard navigation", () => {
  it("keeps Tab between the fields of a row being edited", async () => {
    render(
      <Table rowCount={3} colCount={3} enableEditing editDisplayMode="row" />
    )
    await settle()
    screen.getAllByRole("button", { name: "Edit" })[0]!.click()
    await settle()
    const first = screen.getByDisplayValue("r1c0")
    first.focus()
    await userEvent.keyboard("{Tab}")
    expect(document.activeElement).toBe(screen.getByDisplayValue("r1c1"))
  })

  it("is a single Tab stop even with controls in its cells", async () => {
    render(
      <>
        <button type="button">before</button>
        <Table
          rowCount={5}
          colCount={3}
          enableRowSelection
          enableEditing
          editDisplayMode="row"
        />
        <button type="button">after</button>
      </>
    )
    await settle()
    screen.getByRole("button", { name: "before" }).focus()
    // Into the grid: one stop, on a cell (the header's own controls first).
    for (let i = 0; i < 40; i++) {
      await userEvent.keyboard("{Tab}")
      if (document.activeElement?.closest("tbody")) break
    }
    expect(document.activeElement?.matches("[data-cell-row]")).toBe(true)
    // Out of it with the next Tab: no checkbox or Edit button in between.
    await userEvent.keyboard("{Tab}")
    expect(document.activeElement?.textContent).toBe("after")
  })

  it("is a single Tab stop inside a form", async () => {
    // Radix gives each checkbox a hidden input there.
    render(
      <form>
        <Table rowCount={3} colCount={2} enableRowSelection />
      </form>
    )
    await settle()
    const boxes = screen.getAllByRole("checkbox", { name: "Select row" })
    expect(
      document.querySelectorAll('tbody input[type="checkbox"]')
    ).toHaveLength(3)
    expect(boxes.map((box) => box.tabIndex)).toEqual([-1, -1, -1])
    const cell = boxes[0]!.closest("td")!
    cell.focus()
    await userEvent.keyboard("{Enter}")
    expect(boxes[0]!.getAttribute("aria-checked")).toBe("true")
    expect(document.activeElement).toBe(cell)
  })

  it("outlines the focused cell inside its own edges", async () => {
    render(<Table rowCount={3} colCount={3} />)
    await settle()
    focusCell("r1c0")
    await userEvent.keyboard("[ArrowDown]")
    const cell = document.activeElement as HTMLElement
    expect(cell.textContent).toBe("r2c0")
    // Inside: the neighbouring cells paint over anything drawn outside it.
    const style = getComputedStyle(cell)
    expect(style.outlineStyle).toBe("solid")
    expect(style.outlineWidth).toBe("2px")
    expect(style.outlineOffset).toBe("-2px")
  })

  it("moves between cells with arrows, Home and End", async () => {
    render(<Table rowCount={5} colCount={4} />)
    await settle()
    expect(tabStops()).toBe(1)

    focusCell("r1c0")
    await userEvent.keyboard("[ArrowRight]")
    expect(activeText()).toBe("r1c1")
    await userEvent.keyboard("[ArrowDown]")
    expect(activeText()).toBe("r2c1")
    await userEvent.keyboard("[End]")
    expect(activeText()).toBe("r2c3")
    await userEvent.keyboard("[Home]")
    expect(activeText()).toBe("r2c0")
    await userEvent.keyboard("{Control>}[End]{/Control}")
    expect(activeText()).toBe("r5c3")
    await userEvent.keyboard("{Control>}[Home]{/Control}")
    expect(activeText()).toBe("r1c0")
    expect(tabStops()).toBe(1)
  })

  it.each([
    ["Alt", "ArrowLeft"],
    ["Alt", "ArrowRight"],
    ["Meta", "ArrowLeft"],
    ["Meta", "ArrowUp"],
    ["Meta", "Home"],
    ["Control", "ArrowDown"],
    ["Control", "PageDown"],
  ])("leaves %s+%s to the browser", async (modifier, key) => {
    render(<Table rowCount={5} colCount={4} />)
    await settle()
    focusCell("r2c1")
    // Not a real press: that one would leave the page of the test.
    const event = new KeyboardEvent("keydown", {
      key,
      altKey: modifier === "Alt",
      metaKey: modifier === "Meta",
      ctrlKey: modifier === "Control",
      bubbles: true,
      cancelable: true,
    })
    document.activeElement!.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
    expect(activeText()).toBe("r2c1")
  })

  it("mirrors the arrows right to left, but not Home, End and Ctrl", async () => {
    render(
      <div dir="rtl">
        <Table rowCount={5} colCount={4} columnResizeDirection="rtl" />
      </div>
    )
    await settle()
    focusCell("r2c1")
    await userEvent.keyboard("[ArrowLeft]")
    expect(activeText()).toBe("r2c2")
    await userEvent.keyboard("[ArrowRight]")
    expect(activeText()).toBe("r2c1")
    await userEvent.keyboard("{Control>}[End]{/Control}")
    expect(activeText()).toBe("r5c3")
    await userEvent.keyboard("{Control>}[Home]{/Control}")
    expect(activeText()).toBe("r1c0")
  })

  it.each([
    ["contenteditable", { contentEditable: true }],
    ["role=textbox", { role: "textbox", tabIndex: 0 }],
  ])("leaves the keys to a %s editor in a cell", async (_, editor) => {
    const columns = makeColumns(3)
    columns[1]!.meta = {
      renderEditCell: () => (
        <div {...editor} data-testid="editor" suppressContentEditableWarning>
          rich text
        </div>
      ),
    }
    render(
      <Table
        rowCount={3}
        colCount={3}
        columns={columns}
        enableEditing
        editDisplayMode="row"
      />
    )
    await settle()
    screen.getAllByRole("button", { name: "Edit" })[1]!.click()
    await settle()
    const box = screen.getByTestId("editor")
    box.focus()
    for (const key of ["ArrowLeft", "ArrowUp", "ArrowDown", "Home", "End"]) {
      await userEvent.keyboard(`{${key}}`)
      expect(document.activeElement).toBe(box)
    }
    await userEvent.keyboard("{Tab}")
    expect(document.activeElement).toBe(screen.getByDisplayValue("r2c2"))
  })

  it("steps over an open detail panel", async () => {
    render(
      <Table
        rowCount={5}
        colCount={3}
        renderDetailPanel={({ row }) => `detail-${row.id}`}
      />
    )
    await settle()
    const toggles = screen.getAllByRole("button", {
      name: /toggle row expanded/i,
    })
    await userEvent.click(toggles[1]!)
    await poll(() => screen.queryByText("detail-2")).not.toBeNull()

    focusCell("r2c0")
    await userEvent.keyboard("[ArrowDown]")
    expect(activeText()).toBe("r3c0")
  })

  it("reaches the last row under row virtualization", async () => {
    render(<Table rowCount={1000} colCount={2} enableRowVirtualization />)
    await settle()
    expect(screen.queryByText("r1000c1")).toBeNull()

    focusCell("r1c0")
    await userEvent.keyboard("{Control>}[End]{/Control}")
    await poll(activeText).toBe("r1000c1")

    surface().scrollTop = 0
    await poll(() => screen.queryByText("r1c0")).not.toBeNull()
    await settle()
    expect(tabStops()).toBe(1)
  })

  it("reaches the last column under column virtualization", async () => {
    render(<Table rowCount={5} colCount={40} enableColumnVirtualization />)
    await settle()
    expect(screen.queryByText("r1c39")).toBeNull()

    focusCell("r1c0")
    await userEvent.keyboard("[End]")
    await poll(activeText).toBe("r1c39")
  })

  it("keeps navigating after the focused cell scrolls out of view", async () => {
    render(<Table rowCount={1000} colCount={2} enableRowVirtualization />)
    await settle()
    focusCell("r2c0")

    // Scroll away (as with the mouse wheel): the focused row unmounts.
    surface().scrollTop = surface().scrollHeight
    await poll(() => screen.queryByText("r2c0")).toBeNull()
    await settle()
    expect(surface().contains(document.activeElement)).toBe(true)

    await userEvent.keyboard("[ArrowDown]")
    await poll(activeText).toBe("r3c0")
  })

  it("moves from a pinned top row into the virtualized rows", async () => {
    render(
      <Table
        rowCount={200}
        colCount={2}
        enableRowPinning
        enableRowVirtualization
        initialState={{ rowPinning: { top: ["5"], bottom: [] } }}
      />
    )
    await settle()
    expect(tabStops()).toBe(1)

    focusCell("r5c0")
    await userEvent.keyboard("[ArrowDown]")
    expect(activeText()).toBe("r1c0")
  })
})

describe("controls in a cell", () => {
  /** The cell that holds the control with this name, in the given row. */
  const cellOfControl = (name: string, rowIndex = 0) =>
    screen.getAllByRole("button", { name })[rowIndex]!.closest("td")!

  const focusedName = () =>
    document.activeElement?.getAttribute("aria-label") ??
    document.activeElement?.textContent ??
    ""

  it("opens the row actions menu from the keyboard", async () => {
    render(
      <Table
        rowCount={3}
        colCount={2}
        renderRowActionMenuItems={() => (
          <DropdownMenuItem>Archive</DropdownMenuItem>
        )}
      />
    )
    await settle()
    const cell = cellOfControl("Row actions", 1)
    const trigger = screen.getAllByRole("button", { name: "Row actions" })[1]!
    cell.focus()

    // Enter moves into the cell, onto the menu button, which opens on a key
    // press (not on a click).
    await userEvent.keyboard("{Enter}")
    expect(document.activeElement).toBe(trigger)
    await userEvent.keyboard("{Enter}")
    await poll(() => screen.queryByRole("menu")).not.toBeNull()

    // Escape closes the menu, then goes back to the cell.
    await userEvent.keyboard("{Escape}")
    await poll(() => screen.queryByRole("menu")).toBeNull()
    await poll(() => document.activeElement).toBe(trigger)
    await userEvent.keyboard("{Escape}")
    expect(document.activeElement).toBe(cell)
  })

  it("leaves a key to the control that handled it", async () => {
    render(
      <Table
        rowCount={3}
        colCount={2}
        renderRowActionMenuItems={() => (
          <DropdownMenuItem>Archive</DropdownMenuItem>
        )}
      />
    )
    await settle()
    const trigger = screen.getAllByRole("button", { name: "Row actions" })[0]!
    const cell = trigger.closest("td")!
    focusCell("r1c0")
    await userEvent.keyboard("{End}")
    expect(document.activeElement).toBe(cell)
    await userEvent.keyboard("{Enter}")
    expect(document.activeElement).toBe(trigger)

    // The down arrow opens the menu; the grid does not move to the row below.
    await userEvent.keyboard("{ArrowDown}")
    await poll(() => screen.queryByRole("menu")).not.toBeNull()
    expect(document.querySelector('[data-cell-row][tabindex="0"]')).toBe(cell)
    await userEvent.keyboard("{Escape}")
    await poll(() => screen.queryByRole("menu")).toBeNull()
    await poll(() => document.activeElement).toBe(trigger)
  })

  it("reaches every control of a cell with Tab", async () => {
    const onEdit = vi.fn()
    const onDelete = vi.fn()
    render(
      <>
        <Table
          rowCount={3}
          colCount={2}
          renderRowActions={() => (
            <>
              <button type="button" onClick={onDelete}>
                Delete
              </button>
              <button type="button" onClick={onEdit}>
                Rename
              </button>
            </>
          )}
        />
        <button type="button">after</button>
      </>
    )
    await settle()
    const cell = cellOfControl("Delete")
    cell.focus()

    // Enter does not press the first of several controls: it moves onto it.
    await userEvent.keyboard("{Enter}")
    expect(onDelete).not.toHaveBeenCalled()
    expect(focusedName()).toBe("Delete")

    await userEvent.keyboard("{Tab}")
    expect(focusedName()).toBe("Rename")
    await userEvent.keyboard("{Enter}")
    expect(onEdit).toHaveBeenCalledTimes(1)

    await userEvent.keyboard("{Shift>}{Tab}{/Shift}")
    expect(focusedName()).toBe("Delete")
    // Back from the first control to the cell.
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}")
    expect(document.activeElement).toBe(cell)

    // Escape also goes back to the cell.
    await userEvent.keyboard("{F2}")
    expect(focusedName()).toBe("Delete")
    await userEvent.keyboard("{Escape}")
    expect(document.activeElement).toBe(cell)

    // Tab from the last control leaves the grid.
    await userEvent.keyboard("{Enter}{Tab}{Tab}")
    expect(focusedName()).toBe("after")
  })

  it("still presses the only control of a cell with Enter", async () => {
    render(<Table rowCount={3} colCount={2} enableRowSelection />)
    await settle()
    const checkbox = screen.getAllByRole("checkbox", {
      name: /select row/i,
    })[0]!
    const cell = checkbox.closest("td")!
    cell.focus()
    await userEvent.keyboard("{Enter}")
    await poll(() => checkbox.getAttribute("aria-checked")).toBe("true")
    expect(document.activeElement).toBe(cell)
  })

  it("moves a row from its drag handle with the keyboard", async () => {
    const onRowOrderChange = vi.fn()
    render(
      <Table
        rowCount={4}
        colCount={2}
        enableRowOrdering
        onRowOrderChange={onRowOrderChange}
      />
    )
    await settle()
    const handle = screen.getAllByRole("button", { name: /reorder row/i })[0]!
    const cell = handle.closest("td")!
    cell.focus()

    // Enter moves onto the handle, which picks its row up on Space.
    await userEvent.keyboard("{Enter}")
    expect(document.activeElement).toBe(handle)
    await userEvent.keyboard("[Space]")
    await userEvent.keyboard("[ArrowDown]")
    // The arrow moved the row, not the grid's focus.
    expect(document.activeElement).toBe(handle)
    await userEvent.keyboard("[Space]")
    await nextFrame()

    expect(onRowOrderChange).toHaveBeenCalledTimes(1)
    expect(onRowOrderChange.mock.calls[0]![0]).toBe("1")
    expect(onRowOrderChange.mock.calls[0]![1]).toBe("2")
  })
})
