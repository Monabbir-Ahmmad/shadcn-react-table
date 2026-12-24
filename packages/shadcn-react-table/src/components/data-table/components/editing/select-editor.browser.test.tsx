import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { userEvent } from "vitest/browser"

import { DataTable } from "../../core/data-table"
import type { DataTableInstance, UseDataTableOptions } from "../../core/types"
import { useDataTable } from "../../core/use-data-table"

afterEach(cleanup)

type Person = { id: string; name: string; city: string }

const people: Person[] = [
  { id: "1", name: "Mason", city: "Oslo" },
  { id: "2", name: "Lily", city: "Rome" },
]

const save = vi.fn()
beforeEach(() => save.mockClear())

let table!: DataTableInstance<Person>
const onTable = (instance: DataTableInstance<Person>) => {
  table = instance
}

function Harness(options: Partial<UseDataTableOptions<Person>>) {
  const instance = useDataTable<Person>({
    columns: [
      { accessorKey: "name", header: "Name" },
      {
        accessorKey: "city",
        header: "City",
        meta: {
          editVariant: "select",
          editSelectOptions: ["Oslo", "Rome", "Nowhere"].map((city) => ({
            label: city,
            value: city,
          })),
          validate: (value) => (value === "Nowhere" ? "Not a city" : undefined),
        },
      },
    ],
    data: people,
    getRowId: (row) => row.id,
    enableEditing: true,
    editDisplayMode: "cell",
    onEditingCellSave: ({ value }) => save(value),
    ...options,
  })
  onTable(instance)
  return (
    <>
      <DataTable table={instance} />
      <button type="button">Outside</button>
    </>
  )
}

const trigger = () => document.querySelector('tbody [role="combobox"]')
const list = () => screen.queryByRole("listbox")
const option = (name: string) => screen.getByRole("option", { name })

/** Long enough for the list to give the focus back and for a late event to
 *  show. */
const settle = () =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, 60)))

async function openEditor(options?: Parameters<typeof Harness>[0]) {
  render(<Harness {...options} />)
  await userEvent.click(screen.getByRole("button", { name: "Oslo" }))
  await expect.poll(() => document.activeElement === trigger()).toBe(true)
}

async function openList() {
  await userEvent.click(trigger()!)
  await expect.poll(list).not.toBeNull()
  await settle()
}

const expectLeft = async () => {
  await expect.poll(trigger).toBeNull()
  expect(table.getState().editingCell).toBeNull()
  expect(save).not.toHaveBeenCalled()
}

describe("select editor of a cell", () => {
  it("closes the list on Escape, then the editor", async () => {
    await openEditor()
    await openList()
    await userEvent.keyboard("{Escape}")
    await expect.poll(list).toBeNull()
    await settle()
    expect(document.activeElement).toBe(trigger())
    await userEvent.keyboard("{Escape}")
    await expectLeft()
    // The keyboard goes on from the cell.
    await settle()
    expect(document.activeElement?.closest("td")?.dataset.columnId).toBe("city")
  })

  it("leaves with Escape while the grid's own keys are off", async () => {
    await openEditor({ enableKeyboardNavigation: false })
    await userEvent.keyboard("{Escape}")
    await expectLeft()
  })

  it("keeps full screen on the Escape that leaves the editor", async () => {
    await openEditor({ initialState: { isFullscreen: true } })
    await userEvent.keyboard("{Escape}")
    await expectLeft()
    expect(table.getState().isFullscreen).toBe(true)
  })

  it("leaves when the current value is picked again", async () => {
    await openEditor()
    await openList()
    await userEvent.click(option("Oslo"))
    await expectLeft()
  })

  it("leaves when the list is closed with a press outside", async () => {
    await openEditor()
    await openList()
    fireEvent.pointerDown(document.body, { pointerType: "mouse" })
    await expectLeft()
  })

  it("leaves when the user tabs or clicks away", async () => {
    await openEditor()
    await userEvent.keyboard("{Tab}")
    await expectLeft()
    await userEvent.click(screen.getByRole("button", { name: "Oslo" }))
    await userEvent.click(screen.getByRole("button", { name: "Outside" }))
    await expectLeft()
  })

  it("saves a pick once and leaves", async () => {
    await openEditor()
    await openList()
    await userEvent.click(option("Rome"))
    await expect.poll(trigger).toBeNull()
    await settle()
    expect(save.mock.calls).toEqual([["Rome"]])
  })

  it("stays with its message after an invalid pick, until it is left", async () => {
    await openEditor()
    await openList()
    await userEvent.click(option("Nowhere"))
    await expect.poll(list).toBeNull()
    await settle()
    expect(screen.getByText("Not a city")).toBeTruthy()
    expect(document.activeElement).toBe(trigger())
    await userEvent.keyboard("{Tab}")
    await expectLeft()
  })

  it("stays open when it was opened from the cell menu", async () => {
    render(<Harness enableCellActions />)
    await userEvent.click(screen.getByText("Oslo"), { button: "right" })
    await userEvent.click(await screen.findByRole("menuitem", { name: "Edit" }))
    await settle()
    expect(trigger()).not.toBeNull()
  })
})

describe("select editor among others", () => {
  it.each(["table", "row", "modal"] as const)(
    "stays when it is closed or left (%s)",
    async (editDisplayMode) => {
      render(<Harness editDisplayMode={editDisplayMode} />)
      if (editDisplayMode !== "table") {
        act(() => table.beginRowEdit(table.getRow("1")))
      }
      await settle()
      const select = () => screen.getAllByRole("combobox")[0]!
      await userEvent.click(select())
      await expect.poll(list).not.toBeNull()
      await settle()
      await userEvent.click(option("Oslo"))
      await expect.poll(list).toBeNull()
      await settle()
      expect(document.activeElement).toBe(select())
      await userEvent.keyboard("{Shift>}{Tab}{/Shift}")
      await settle()
      expect(screen.getAllByRole("combobox").length).toBeGreaterThan(0)
      expect(table.getState().editingRowId).toBe(
        editDisplayMode === "table" ? null : "1"
      )
      expect(save).not.toHaveBeenCalled()
    }
  )
})
