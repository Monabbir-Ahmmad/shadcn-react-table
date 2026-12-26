import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { DataTable } from "../../core/data-table"
import type { DataTableInstance, UseDataTableOptions } from "../../core/types"
import { useDataTable } from "../../core/use-data-table"

afterEach(cleanup)

type Person = { id: string; name: string; city: string }

const people: Person[] = [{ id: "1", name: "Mason", city: "Oslo" }]

type Options = Partial<UseDataTableOptions<Person>>

let instance!: DataTableInstance<Person>
const onTable = (table: DataTableInstance<Person>) => {
  instance = table
}

function Harness(options: Options) {
  const table = useDataTable<Person>({
    columns: [
      {
        accessorKey: "name",
        header: "Name",
        meta: {
          validate: (value) => (value === "" ? "Required" : undefined),
        },
      },
      { accessorKey: "city", header: "City" },
    ],
    data: people,
    getRowId: (row) => row.id,
    enableEditing: true,
    ...options,
  })
  onTable(table)
  return <DataTable table={table} />
}

function editRow(options: Options) {
  render(<Harness {...options} />)
  fireEvent.click(screen.getByRole("button", { name: "Edit" }))
}

/** Opens the inline create row and types a name into it. */
function createRow(options: Options) {
  render(
    <Harness
      createDisplayMode="row"
      createRowDefaults={{ name: "New", city: "Paris" }}
      {...options}
    />
  )
  act(() => instance.beginCreate())
  fireEvent.change(field("New"), { target: { value: "Ada" } })
}

const field = (value: string) => screen.getByDisplayValue(value)

describe("row edit mode keys", () => {
  it("saves the row on Enter", () => {
    const onEditingRowSave = vi.fn()
    editRow({ editDisplayMode: "row", onEditingRowSave })
    fireEvent.change(field("Mason"), { target: { value: "Max" } })
    fireEvent.keyDown(field("Max"), { key: "Enter" })
    expect(onEditingRowSave).toHaveBeenCalledTimes(1)
    expect(onEditingRowSave.mock.calls[0]![0].values).toEqual({
      name: "Max",
      city: "Oslo",
    })
  })

  it("does not save when focus moves between the row's fields", () => {
    const onEditingRowSave = vi.fn()
    editRow({ editDisplayMode: "row", onEditingRowSave })
    fireEvent.change(field("Mason"), { target: { value: "Max" } })
    fireEvent.blur(field("Max"))
    expect(onEditingRowSave).not.toHaveBeenCalled()
    expect(field("Max")).toBeTruthy()
  })

  it("cancels the row edit on Escape", () => {
    const onEditingRowSave = vi.fn()
    editRow({ editDisplayMode: "row", onEditingRowSave })
    fireEvent.change(field("Mason"), { target: { value: "Max" } })
    fireEvent.keyDown(field("Max"), { key: "Escape" })
    expect(onEditingRowSave).not.toHaveBeenCalled()
    expect(screen.queryByDisplayValue("Max")).toBeNull()
    expect(screen.getByText("Mason")).toBeTruthy()
  })

  it("blocks saving while a field fails validation", () => {
    const onEditingRowSave = vi.fn()
    editRow({ editDisplayMode: "row", onEditingRowSave })
    fireEvent.change(field("Mason"), { target: { value: "" } })
    const save = screen.getByRole("button", { name: "Save" })
    expect(save).toHaveProperty("disabled", true)
    fireEvent.click(save)
    fireEvent.keyDown(field(""), { key: "Enter" })
    expect(onEditingRowSave).not.toHaveBeenCalled()
  })
})

describe("inline create row keys", () => {
  it("saves the new row on Enter", () => {
    const onCreatingRowSave = vi.fn()
    createRow({ onCreatingRowSave })
    fireEvent.keyDown(field("Ada"), { key: "Enter" })
    expect(onCreatingRowSave).toHaveBeenCalledTimes(1)
    expect(onCreatingRowSave.mock.calls[0]![0].values).toEqual({
      name: "Ada",
      city: "Paris",
    })
  })

  it("does not save on Enter while a field is invalid or a save runs", () => {
    const onCreatingRowSave = vi.fn()
    createRow({ onCreatingRowSave })
    fireEvent.change(field("Ada"), { target: { value: "" } })
    fireEvent.keyDown(field("Paris"), { key: "Enter" })
    cleanup()
    createRow({ onCreatingRowSave, isSaving: true })
    fireEvent.keyDown(field("Ada"), { key: "Enter" })
    expect(onCreatingRowSave).not.toHaveBeenCalled()
  })

  it("cancels on Escape", () => {
    const onCreatingRowSave = vi.fn()
    const onCreatingRowCancel = vi.fn()
    createRow({ onCreatingRowSave, onCreatingRowCancel })
    fireEvent.keyDown(field("Ada"), { key: "Escape" })
    expect(instance.getState().isCreating).toBe(false)
    expect(onCreatingRowCancel).toHaveBeenCalledTimes(1)
    expect(onCreatingRowSave).not.toHaveBeenCalled()
  })
})

describe("edit dialog keys", () => {
  it("saves on Enter", () => {
    const onEditingRowSave = vi.fn()
    editRow({ editDisplayMode: "modal", onEditingRowSave })
    fireEvent.change(field("Oslo"), { target: { value: "Bergen" } })
    fireEvent.keyDown(field("Bergen"), { key: "Enter" })
    expect(onEditingRowSave).toHaveBeenCalledTimes(1)
    expect(onEditingRowSave.mock.calls[0]![0].values).toEqual({
      name: "Mason",
      city: "Bergen",
    })
  })

  it("does not save on Enter while a field fails validation", () => {
    const onEditingRowSave = vi.fn()
    editRow({ editDisplayMode: "modal", onEditingRowSave })
    fireEvent.change(field("Mason"), { target: { value: "" } })
    fireEvent.keyDown(field(""), { key: "Enter" })
    expect(onEditingRowSave).not.toHaveBeenCalled()
  })
})

describe("keys of an input method", () => {
  it.each(["row", "modal"] as const)(
    "leave a form in %s mode open and unsaved",
    (editDisplayMode) => {
      const onEditingRowSave = vi.fn()
      editRow({ editDisplayMode, onEditingRowSave })
      fireEvent.change(field("Mason"), { target: { value: "Max" } })
      for (const key of ["Enter", "Escape"]) {
        fireEvent.keyDown(field("Max"), { key, isComposing: true })
        fireEvent.keyDown(field("Max"), { key, keyCode: 229 })
      }
      expect(onEditingRowSave).not.toHaveBeenCalled()
      expect(field("Max")).toBeTruthy()
      fireEvent.keyDown(field("Max"), { key: "Escape" })
      expect(screen.queryByDisplayValue("Max")).toBeNull()
    }
  )

  it("leave the inline create row open and unsaved", () => {
    const onCreatingRowSave = vi.fn()
    createRow({ onCreatingRowSave })
    for (const key of ["Enter", "Escape"]) {
      fireEvent.keyDown(field("Ada"), { key, isComposing: true })
      fireEvent.keyDown(field("Ada"), { key, keyCode: 229 })
    }
    expect(onCreatingRowSave).not.toHaveBeenCalled()
    expect(field("Ada")).toBeTruthy()
  })
})

describe("edit dialog", () => {
  it("ties each label to its field", () => {
    editRow({ editDisplayMode: "modal" })
    const dialog = screen.getByRole("dialog")
    for (const [text, value] of [
      ["Name", "Mason"],
      ["City", "Oslo"],
    ] as const) {
      const label = within(dialog).getByText(text, { selector: "label" })
      expect(label.getAttribute("for")).toBe(field(value).id)
      expect(field(value).id).not.toBe("")
    }
  })
})
