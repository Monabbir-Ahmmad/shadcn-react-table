import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import * as React from "react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { DataTable } from "../../core/data-table"
import type { DataTableColumnDef } from "../../core/table-types"
import type { DataTableInstance, UseDataTableOptions } from "../../core/types"
import { useDataTable } from "../../core/use-data-table"

// jsdom lacks these; Radix Select / Base UI call them when opening.
beforeAll(() => {
  Element.prototype.scrollIntoView = () => {}
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.releasePointerCapture = () => {}
})

// Vitest globals are off in this package, so Testing Library does not
// auto-cleanup; without this the DOM leaks between tests.
afterEach(cleanup)

type Person = { id: string; name: string; status: string }

const people: Person[] = [
  { id: "1", name: "Mason", status: "a" },
  { id: "2", name: "Lily", status: "b" },
  { id: "3", name: "Jack", status: "a" },
]

const columns: DataTableColumnDef<Person>[] = [
  { accessorKey: "name", header: "Name" },
  {
    accessorKey: "status",
    header: "Status",
    meta: {
      editVariant: "select",
      filterSelectOptions: [
        { label: "a", value: "a" },
        { label: "b", value: "b" },
      ],
    },
  },
]

type Options = Partial<UseDataTableOptions<Person>>

/** Mounts a table and hands the instance back through `onTable`. */
function Harness({
  onTable,
  ...options
}: Options & { onTable?: (table: DataTableInstance<Person>) => void }) {
  const table = useDataTable<Person>({
    columns,
    data: people,
    getRowId: (row) => row.id,
    ...options,
  })
  onTable?.(table)
  return <DataTable table={table} />
}

function mount(options: Options = {}) {
  let instance!: DataTableInstance<Person>
  const view = render(<Harness {...options} onTable={(t) => (instance = t)} />)
  return { view, table: () => instance }
}

async function pickOption(name: string) {
  const trigger = within(screen.getByRole("grid")).getAllByRole("combobox")[0]!
  trigger.focus()
  fireEvent.keyDown(trigger, { key: "Enter" })
  const option = await screen.findByRole("option", { name })
  option.focus()
  fireEvent.keyDown(option, { key: "Enter" })
}

describe("select cell editor", () => {
  it("saves the picked value in cell mode and exits editing", async () => {
    const onEditingCellSave = vi.fn()
    const { table } = mount({
      enableEditing: true,
      editDisplayMode: "cell",
      onEditingCellSave,
    })
    act(() => table().setEditingCell({ rowId: "1", columnId: "status" }))
    await pickOption("b")
    expect(onEditingCellSave).toHaveBeenCalledTimes(1)
    expect(onEditingCellSave.mock.calls[0]![0].value).toBe("b")
    // Once the list has given the focus back.
    await waitFor(() => expect(table().getState().editingCell).toBeNull())
  })

  it("saves the picked value, not the previous one, in table mode", async () => {
    const onEditingCellSave = vi.fn()
    mount({ enableEditing: true, editDisplayMode: "table", onEditingCellSave })
    await pickOption("b")
    expect(onEditingCellSave).toHaveBeenCalledTimes(1)
    expect(onEditingCellSave.mock.calls[0]![0].value).toBe("b")
  })

  it("does not save when validation rejects the picked value", async () => {
    const onEditingCellSave = vi.fn()
    const validating: DataTableColumnDef<Person>[] = columns.map((c) =>
      "accessorKey" in c && c.accessorKey === "status"
        ? {
            ...c,
            meta: {
              ...c.meta,
              validate: (v: unknown) => (v === "b" ? "no b" : undefined),
            },
          }
        : c
    )
    render(
      <Harness
        columns={validating}
        enableEditing
        editDisplayMode="table"
        onEditingCellSave={onEditingCellSave}
      />
    )
    await pickOption("b")
    expect(onEditingCellSave).not.toHaveBeenCalled()
    expect(screen.getAllByText("no b").length).toBeGreaterThan(0)
  })

  it("keeps a numeric column's values numeric", async () => {
    type Task = { id: string; priority: number }
    const onEditingCellSave = vi.fn()
    function Numeric() {
      const table = useDataTable<Task>({
        columns: [
          {
            accessorKey: "priority",
            header: "Priority",
            meta: {
              editVariant: "select",
              filterSelectOptions: [
                { label: "1", value: "1" },
                { label: "2", value: "2" },
              ],
            },
          },
        ],
        data: [{ id: "1", priority: 1 }],
        getRowId: (row) => row.id,
        enableEditing: true,
        editDisplayMode: "table",
        onEditingCellSave,
      })
      return <DataTable table={table} />
    }
    render(<Numeric />)
    await pickOption("2")
    expect(onEditingCellSave).toHaveBeenCalledTimes(1)
    expect(onEditingCellSave.mock.calls[0]![0].value).toBe(2)
  })
})

describe("click-to-edit alignment", () => {
  it("keeps the column's alignment on the cell's edit button", () => {
    const aligned: DataTableColumnDef<Person>[] = [
      { accessorKey: "name", header: "Name" },
      { accessorKey: "status", header: "Status", meta: { align: "right" } },
    ]
    render(<Harness columns={aligned} enableEditing editDisplayMode="cell" />)
    const button = screen.getAllByText("a")[0]!.closest("button")!
    expect(button.className).toContain("text-end")
    expect(button.className).not.toContain("text-start")
  })
})

describe("table mode text editor", () => {
  const withName = (name: string) => [
    { ...people[0]!, name },
    ...people.slice(1),
  ]
  const field = (value: string) => screen.getByDisplayValue(value)

  function mountTable() {
    const save = vi.fn()
    const ui = (data: Person[]) => (
      <Harness
        data={data}
        enableEditing
        editDisplayMode="table"
        onEditingCellSave={save}
      />
    )
    const { rerender } = render(ui(people))
    return {
      saved: () => save.mock.calls.map(([args]) => args.value as unknown),
      refresh: (data: Person[]) => rerender(ui(data)),
    }
  }

  it("shows refreshed data, and leaving the field saves nothing", () => {
    const { saved, refresh } = mountTable()
    refresh(withName("Maya"))
    fireEvent.focus(field("Maya"))
    fireEvent.blur(field("Maya"))
    expect(saved()).toEqual([])
  })

  it("keeps what the user is typing when the data refreshes", () => {
    const { saved, refresh } = mountTable()
    fireEvent.change(field("Mason"), { target: { value: "Mas" } })
    refresh(withName("Maya"))
    fireEvent.blur(field("Mas"))
    expect(saved()).toEqual(["Mas"])
  })

  it("shows the saved text until the data changes, then the data", () => {
    const { saved, refresh } = mountTable()
    fireEvent.change(field("Mason"), { target: { value: "maya!" } })
    fireEvent.keyDown(field("maya!"), { key: "Enter" })
    expect(saved()).toEqual(["maya!"])
    expect(field("maya!")).toBeTruthy()
    // The server cleaned the value up.
    refresh(withName("Maya"))
    expect(field("Maya")).toBeTruthy()
    // Back to the first value: the old draft does not return.
    refresh(people)
    fireEvent.blur(field("Mason"))
    expect(saved()).toEqual(["maya!"])
  })

  it("forgets an edit that was typed back to the value", () => {
    const { saved, refresh } = mountTable()
    fireEvent.change(field("Mason"), { target: { value: "Maso" } })
    fireEvent.change(field("Maso"), { target: { value: "Mason" } })
    fireEvent.blur(field("Mason"))
    refresh(withName("Maya"))
    fireEvent.blur(field("Maya"))
    expect(saved()).toEqual([])
  })

  it("goes back to the current data on Escape", () => {
    const { saved, refresh } = mountTable()
    fireEvent.change(field("Mason"), { target: { value: "Mas" } })
    refresh(withName("Maya"))
    fireEvent.keyDown(field("Mas"), { key: "Escape" })
    fireEvent.blur(field("Maya"))
    expect(saved()).toEqual([])
  })

  it("drops a saved text when new data holds the old value again", () => {
    const { saved, refresh } = mountTable()
    fireEvent.change(field("Mason"), { target: { value: "Maya" } })
    fireEvent.keyDown(field("Maya"), { key: "Enter" })
    // The save was refused, and the refetch says so.
    refresh(withName("Mason"))
    fireEvent.blur(field("Mason"))
    expect(saved()).toEqual(["Maya"])
  })

  it("does not save again on blur what Enter has just saved", () => {
    const { saved } = mountTable()
    fireEvent.change(field("Mason"), { target: { value: "Maya" } })
    fireEvent.keyDown(field("Maya"), { key: "Enter" })
    fireEvent.blur(field("Maya"))
    fireEvent.focus(field("Maya"))
    fireEvent.blur(field("Maya"))
    expect(saved()).toEqual(["Maya"])
  })

  it("saves again on a second Enter, and what is typed after a save", () => {
    const { saved } = mountTable()
    fireEvent.change(field("Mason"), { target: { value: "Maya" } })
    fireEvent.blur(field("Maya"))
    fireEvent.keyDown(field("Maya"), { key: "Enter" })
    expect(saved()).toEqual(["Maya", "Maya"])
    fireEvent.change(field("Maya"), { target: { value: "Mia" } })
    fireEvent.blur(field("Mia"))
    expect(saved()).toEqual(["Maya", "Maya", "Mia"])
  })
})

describe("cell editor after a press whose release never comes", () => {
  const editingCell = (table: () => DataTableInstance<Person>) =>
    table().getState().editingCell

  /** Opens the Name editor of the first row with "Maya" typed in it. */
  function openEditor() {
    const save = vi.fn()
    const { table } = mount({
      enableEditing: true,
      editDisplayMode: "cell",
      onEditingCellSave: ({ value }) => save(value),
    })
    act(() => table().setEditingCell({ rowId: "1", columnId: "name" }))
    fireEvent.change(screen.getByDisplayValue("Mason"), {
      target: { value: "Maya" },
    })
    return { table, saved: () => save.mock.calls.flat() }
  }

  const press = (target: Element) => {
    fireEvent.pointerDown(target, { buttons: 1 })
    fireEvent.mouseDown(target, { buttons: 1 })
  }

  /** A press next to the table, which takes the focus out of the editor. */
  const pressOutside = () => {
    press(document.body)
    fireEvent.blur(screen.getByDisplayValue("Maya"))
  }

  it.each([
    ["a key goes down", () => fireEvent.keyDown(document.body, { key: "Tab" })],
    [
      "the pointer moves with no button down",
      () => fireEvent.pointerMove(document.body, { buttons: 0 }),
    ],
    [
      "the mouse moves with no button down",
      () => fireEvent.mouseMove(document.body, { buttons: 0 }),
    ],
    ["the window loses the focus", () => fireEvent.blur(window)],
  ])("closes the editor that was left once %s", (_, happen) => {
    const { table, saved } = openEditor()
    pressOutside()
    expect(editingCell(table)).toEqual({ rowId: "1", columnId: "name" })
    happen()
    expect(editingCell(table)).toBeNull()
    expect(saved()).toEqual(["Maya"])
  })

  it.each([
    [
      "the pointer moves with the button down",
      () => fireEvent.pointerMove(document.body, { buttons: 1 }),
    ],
    [
      "a held key repeats",
      () => fireEvent.keyDown(document.body, { key: "a", repeat: true }),
    ],
    // The modifier of a Shift, Ctrl or Cmd click can be a moment late.
    ...["Shift", "Control", "Alt", "Meta"].map(
      (key): [string, () => boolean] => [
        `only ${key} goes down`,
        () => fireEvent.keyDown(document.body, { key }),
      ]
    ),
    ["something else loses the focus", () => fireEvent.blur(document.body)],
  ])("waits for the release while %s", async (_, happen) => {
    const { table, saved } = openEditor()
    pressOutside()
    happen()
    expect(editingCell(table)).toEqual({ rowId: "1", columnId: "name" })
    fireEvent.mouseUp(document.body)
    await waitFor(() => expect(editingCell(table)).toBeNull())
    expect(saved()).toEqual(["Maya"])
  })

  it("saves once and closes on Enter", () => {
    const { table, saved } = openEditor()
    const input = screen.getByDisplayValue("Maya")
    press(input)
    fireEvent.keyDown(input, { key: "Enter" })
    expect(editingCell(table)).toBeNull()
    expect(saved()).toEqual(["Maya"])
  })

  it("closes without a save on Escape", () => {
    const { table, saved } = openEditor()
    const input = screen.getByDisplayValue("Maya")
    press(input)
    fireEvent.keyDown(input, { key: "Escape" })
    expect(editingCell(table)).toBeNull()
    expect(saved()).toEqual([])
    expect(screen.getByRole("button", { name: "Mason" })).toBeTruthy()
  })
})

describe("keys of an input method", () => {
  // Safari ends the composition before the key press, which then only has the
  // key code.
  it.each([
    ["isComposing", { isComposing: true }],
    ["key code 229", { keyCode: 229 }],
  ])("neither save nor cancel a cell (%s)", (_, composing) => {
    const onEditingCellSave = vi.fn()
    const { table } = mount({
      enableEditing: true,
      editDisplayMode: "cell",
      onEditingCellSave,
    })
    act(() => table().setEditingCell({ rowId: "1", columnId: "name" }))
    const input = screen.getByDisplayValue("Mason")
    fireEvent.change(input, { target: { value: "\u307e" } })
    fireEvent.keyDown(input, { key: "Enter", ...composing })
    fireEvent.keyDown(input, { key: "Escape", ...composing })
    expect(onEditingCellSave).not.toHaveBeenCalled()
    expect(screen.getByDisplayValue("\u307e")).toBeTruthy()
    fireEvent.keyDown(input, { key: "Enter" })
    expect(onEditingCellSave.mock.calls[0]![0].value).toBe("\u307e")
  })
})
