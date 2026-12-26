import { act, cleanup, render, screen } from "@testing-library/react"
import * as React from "react"
import { userEvent } from "vitest/browser"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { nextFrame } from "../../../../../test/browser/pointer"
import { DataTable } from "../../core/data-table"
import type { DataTableInstance } from "../../core/types"
import { useDataTable } from "../../core/use-data-table"

afterEach(cleanup)

type Person = { id: string; name: string; city: string }

const people: Person[] = [
  { id: "1", name: "Mason", city: "Oslo" },
  { id: "2", name: "Lily", city: "Rome" },
]

type Form = "row" | "modal" | "create row" | "create modal"
const FORMS: Form[] = ["row", "modal", "create row", "create modal"]

let table!: DataTableInstance<Person>
const onTable = (instance: DataTableInstance<Person>) => {
  table = instance
}
/** Ends the save that is running. */
let finish!: (saved: boolean) => void
const save = vi.fn()
beforeEach(() => save.mockClear())

function Harness({ form }: { form: Form }) {
  const [isSaving, setIsSaving] = React.useState(false)
  const mode = form.endsWith("modal") ? "modal" : "row"
  const onSave = ({ exit }: { exit: () => void }) => {
    save()
    setIsSaving(true)
    finish = (saved) => {
      setIsSaving(false)
      if (saved) exit()
    }
  }
  const instance = useDataTable<Person>({
    columns: [
      { accessorKey: "name", header: "Name" },
      { accessorKey: "city", header: "City" },
    ],
    data: people,
    getRowId: (row) => row.id,
    enableEditing: true,
    editDisplayMode: mode,
    createDisplayMode: mode,
    isSaving,
    onEditingRowSave: onSave,
    onCreatingRowSave: onSave,
  })
  onTable(instance)
  return <DataTable table={instance} />
}

const saveButton = () => screen.queryByRole("button", { name: "Save" })
const isOpen = () => {
  const { editingRowId, isCreating } = table.getState()
  return editingRowId !== null || isCreating
}

async function settle() {
  for (let i = 0; i < 4; i++) await nextFrame()
}

async function press(keys: string) {
  await userEvent.keyboard(keys)
  await settle()
}

/** Opens the form and saves it with a key on its Save button. */
async function saveWith(key: string, form: Form) {
  render(<Harness form={form} />)
  act(() =>
    form.startsWith("create")
      ? table.beginCreate()
      : table.beginRowEdit(table.getRow("1"))
  )
  await settle()
  saveButton()!.focus()
  await press(key)
  expect(save).toHaveBeenCalledTimes(1)
}

describe("the Save button while a save is running", () => {
  it.each(FORMS)("keeps the focus and does nothing (%s)", async (form) => {
    await saveWith("{Enter}", form)
    const button = saveButton()!
    expect(document.activeElement).toBe(button)
    expect(button.getAttribute("aria-disabled")).toBe("true")
    await expect.poll(() => getComputedStyle(button).opacity).toBe("0.5")
    await press("{Enter}")
    await press("[Space]")
    // Playwright does not click what is marked as disabled unless forced to.
    await userEvent.click(button, { force: true })
    expect(save).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(button)
  })

  it.each(FORMS)("saves again after a failed save (%s)", async (form) => {
    await saveWith("[Space]", form)
    act(() => finish(false))
    await settle()
    expect(document.activeElement).toBe(saveButton())
    expect(saveButton()!.hasAttribute("aria-disabled")).toBe(false)
    await press("{Enter}")
    expect(save).toHaveBeenCalledTimes(2)
  })

  it.each(["row", "modal"] as const)(
    "lets Escape cancel after a failed save (%s)",
    async (form) => {
      await saveWith("{Enter}", form)
      act(() => finish(false))
      await settle()
      await press("{Escape}")
      expect(isOpen()).toBe(false)
    }
  )

  it("gives the focus to the row's Edit button once it is saved", async () => {
    await saveWith("{Enter}", "row")
    act(() => finish(true))
    await settle()
    expect(isOpen()).toBe(false)
    expect(document.activeElement).toBe(
      screen.getAllByRole("button", { name: "Edit" })[0]
    )
  })
})
