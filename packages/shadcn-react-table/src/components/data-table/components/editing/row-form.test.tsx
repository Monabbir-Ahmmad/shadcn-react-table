import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { DataTable } from "../../core/data-table"
import type { DataTableInstance, UseDataTableOptions } from "../../core/types"
import { useDataTable } from "../../core/use-data-table"

afterEach(cleanup)

type Person = { id: string; name: string; city: string }

const people: Person[] = [
  { id: "1", name: "Mason", city: "Oslo" },
  { id: "2", name: "Lily", city: "Rome" },
]

type Options = Partial<UseDataTableOptions<Person>>

function Harness({
  onTable,
  ...options
}: Options & { onTable: (table: DataTableInstance<Person>) => void }) {
  const table = useDataTable<Person>({
    columns: [
      { accessorKey: "name", header: "Name" },
      {
        accessorKey: "city",
        header: "City",
        meta: { validate: (value) => (value ? undefined : "Required") },
      },
    ],
    data: people,
    getRowId: (row) => row.id,
    ...options,
  })
  onTable(table)
  return <DataTable table={table} />
}

function mount(options: Options) {
  let instance!: DataTableInstance<Person>
  const ui = (more?: Options) => (
    <Harness {...options} {...more} onTable={(table) => (instance = table)} />
  )
  const { rerender } = render(ui())
  return {
    table: () => instance,
    state: () => instance.getState(),
    edit: (id: string) => act(() => instance.beginRowEdit(instance.getRow(id))),
    create: () => act(() => instance.beginCreate()),
    update: (more: Options) => rerender(ui(more)),
  }
}

const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }))
const type = (from: string, to: string) =>
  fireEvent.change(screen.getByDisplayValue(from), { target: { value: to } })
const saveButton = () =>
  screen.getByRole<HTMLButtonElement>("button", { name: "Save" })

const MODES = ["row", "modal"] as const

describe("exit() of a save that finishes late", () => {
  /** A table whose saves hand back their `exit` instead of calling it. */
  function mountSaving(mode: (typeof MODES)[number], options?: Options) {
    const exits: (() => void)[] = []
    const keep = ({ exit }: { exit: () => void }) => void exits.push(exit)
    const view = mount({
      enableEditing: true,
      editDisplayMode: mode,
      createDisplayMode: mode,
      createRowDefaults: { name: "New", city: "Paris" },
      onEditingRowSave: keep,
      onCreatingRowSave: keep,
      ...options,
    })
    return { ...view, exit: (index: number) => act(() => exits[index]!()) }
  }

  it.each(MODES)("leaves another row's edit alone (%s)", (mode) => {
    const { edit, exit, state } = mountSaving(mode)
    edit("1")
    press("Save")
    press("Cancel")
    edit("2")
    type("Lily", "Lila")
    exit(0)
    expect(state().editingRowId).toBe("2")
    expect(state().rowDraft.name).toBe("Lila")
  })

  it.each(MODES)("leaves a new edit of the same row alone (%s)", (mode) => {
    const { edit, exit, state } = mountSaving(mode)
    edit("1")
    press("Save")
    press("Cancel")
    edit("1")
    type("Mason", "Max")
    exit(0)
    expect(state().editingRowId).toBe("1")
    expect(state().rowDraft.name).toBe("Max")
  })

  it.each(MODES)("leaves a second new row alone (%s)", (mode) => {
    const { create, exit, state } = mountSaving(mode)
    create()
    press("Save")
    press("Cancel")
    create()
    type("New", "Newer")
    exit(0)
    expect(state().isCreating).toBe(true)
    expect(state().rowDraft.name).toBe("Newer")
  })

  it.each(MODES)("closes its own form, once (%s)", (mode) => {
    const { create, edit, exit, state } = mountSaving(mode)
    edit("1")
    press("Save")
    exit(0)
    expect(state().editingRowId).toBeNull()
    expect(state().rowDraft).toEqual({})

    create()
    press("Save")
    exit(0)
    expect(state().isCreating).toBe(true)
    exit(1)
    expect(state().isCreating).toBe(false)
    edit("1")
    exit(1)
    expect(state().editingRowId).toBe("1")
  })

  it("closes the form a save was repeated for", () => {
    const { edit, exit, state } = mountSaving("row")
    edit("1")
    press("Save")
    type("Mason", "Max")
    press("Save")
    exit(0)
    expect(state().editingRowId).toBeNull()
  })

  it("leaves a cell alone that was opened after the create form", () => {
    const { create, exit, state, table } = mountSaving("row", {
      editDisplayMode: "cell",
    })
    create()
    press("Save")
    act(() => table().setEditingCell({ rowId: "2", columnId: "name" }))
    exit(0)
    expect(state().isCreating).toBe(false)
    expect(state().editingCell).toEqual({ rowId: "2", columnId: "name" })
  })
})

describe("saving while a save runs", () => {
  it.each(MODES)("is off with `isSaving` (%s)", (mode) => {
    const onEditingRowSave = vi.fn()
    const { edit, update } = mount({
      enableEditing: true,
      editDisplayMode: mode,
      onEditingRowSave,
    })
    edit("1")
    press("Save")
    update({ isSaving: true })
    // Not `disabled`, which would drop the focus.
    expect(saveButton().disabled).toBe(false)
    expect(saveButton().getAttribute("aria-disabled")).toBe("true")
    press("Save")
    fireEvent.keyDown(screen.getByDisplayValue("Mason"), { key: "Enter" })
    expect(onEditingRowSave).toHaveBeenCalledTimes(1)
    update({ isSaving: false })
    press("Save")
    expect(onEditingRowSave).toHaveBeenCalledTimes(2)
  })
})

describe("fields of the create form", () => {
  it.each(MODES)("are shown without `enableEditing` (%s)", (mode) => {
    const onCreatingRowSave = vi.fn()
    const { create } = mount({ createDisplayMode: mode, onCreatingRowSave })
    create()
    fireEvent.change(screen.getByRole("textbox", { name: "Name" }), {
      target: { value: "Ada" },
    })
    // The visible reason why the row can't be saved yet.
    expect(screen.getByText("Required")).toBeTruthy()
    expect(saveButton().disabled).toBe(true)
    fireEvent.change(screen.getByRole("textbox", { name: "City" }), {
      target: { value: "Bern" },
    })
    press("Save")
    expect(onCreatingRowSave.mock.calls[0]![0].values).toEqual({
      name: "Ada",
      city: "Bern",
    })
  })

  const hidden: Options = {
    enableEditing: true,
    initialState: { columnVisibility: { city: false } },
  }

  it("include a hidden column in the dialog, which checks it", () => {
    const { create } = mount({ ...hidden, createDisplayMode: "modal" })
    create()
    expect(screen.getByRole("textbox", { name: "City" })).toBeTruthy()
    expect(saveButton().disabled).toBe(true)
  })

  it("leave a hidden column out of the inline row, which does not check it", () => {
    const { create } = mount({ ...hidden, createDisplayMode: "row" })
    create()
    expect(screen.queryByRole("textbox", { name: "City" })).toBeNull()
    expect(saveButton().disabled).toBe(false)
  })

  it("are checked alike when a row is edited inline", () => {
    const onEditingRowSave = vi.fn()
    const { edit } = mount({
      ...hidden,
      editDisplayMode: "row",
      data: [{ id: "1", name: "Mason", city: "" }],
      onEditingRowSave,
    })
    edit("1")
    expect(saveButton().disabled).toBe(false)
    fireEvent.keyDown(screen.getByDisplayValue("Mason"), { key: "Enter" })
    expect(onEditingRowSave).toHaveBeenCalledTimes(1)
  })
})

describe("a `validate` that returns an empty message", () => {
  const options: Options = {
    enableEditing: true,
    createRowDefaults: { name: "New", city: "Paris" },
    columns: [
      { accessorKey: "name", header: "Name", meta: { validate: () => "" } },
      { accessorKey: "city", header: "City" },
    ],
  }

  it.each(MODES)("does not block the save (%s)", (mode) => {
    const onEditingRowSave = vi.fn()
    const onCreatingRowSave = vi.fn()
    const { create, edit } = mount({
      ...options,
      editDisplayMode: mode,
      createDisplayMode: mode,
      onEditingRowSave,
      onCreatingRowSave,
    })
    edit("1")
    expect(saveButton().disabled).toBe(false)
    press("Save")
    expect(onEditingRowSave).toHaveBeenCalledTimes(1)
    press("Cancel")
    create()
    expect(saveButton().disabled).toBe(false)
    press("Save")
    expect(onCreatingRowSave).toHaveBeenCalledTimes(1)
  })
})
