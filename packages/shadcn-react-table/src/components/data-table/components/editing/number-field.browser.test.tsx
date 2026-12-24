import { act, cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { userEvent } from "vitest/browser"

import { DataTable } from "../../core/data-table"
import type { DataTableInstance, UseDataTableOptions } from "../../core/types"
import { useDataTable } from "../../core/use-data-table"

afterEach(cleanup)

type Item = { id: string; price: number | null }

const items: Item[] = [{ id: "1", price: 7 }]
const zero: Item[] = [{ id: "1", price: 0 }]

let table!: DataTableInstance<Item>
const onTable = (instance: DataTableInstance<Item>) => {
  table = instance
}

function Harness(options: Partial<UseDataTableOptions<Item>>) {
  const instance = useDataTable<Item>({
    columns: [
      {
        accessorKey: "price",
        header: "Price",
        meta: { editVariant: "number" },
      },
    ],
    data: items,
    getRowId: (row) => row.id,
    enableEditing: true,
    ...options,
  })
  onTable(instance)
  return <DataTable table={instance} />
}

const field = () => screen.getByRole<HTMLInputElement>("spinbutton")

/** Real key presses: the browser, not the test, edits the number input. */
async function type(text: string) {
  field().focus()
  field().select()
  await userEvent.keyboard(text)
}

describe("number editor", () => {
  it.each([
    ["1.05", 1.05],
    ["0.007", 0.007],
    ["10.010", 10.01],
    ["-0.5", -0.5],
    ["100", 100],
  ])("keeps %s while it is typed and saves it", async (text, value) => {
    const save = vi.fn()
    render(<Harness editDisplayMode="cell" onEditingCellSave={save} />)
    act(() => table.setEditingCell({ rowId: "1", columnId: "price" }))
    await type(text)
    expect(field().value).toBe(text)
    await userEvent.keyboard("{Enter}")
    expect(save.mock.calls.map(([args]) => args.value as unknown)).toEqual([
      value,
    ])
  })

  it("keeps a decimal in the row draft", async () => {
    const save = vi.fn()
    render(<Harness editDisplayMode="row" onEditingRowSave={save} />)
    act(() => table.beginRowEdit(table.getRow("1")))
    await type("1.05")
    expect(field().value).toBe("1.05")
    await userEvent.keyboard("{Enter}")
    expect(save.mock.calls[0]![0].values).toEqual({ price: 1.05 })
  })

  it("Escape brings the table mode's value back", async () => {
    render(<Harness editDisplayMode="table" />)
    await type("1.05")
    await userEvent.keyboard("{Escape}")
    expect(field().value).toBe("7")
  })

  it("can be emptied", async () => {
    const save = vi.fn()
    render(<Harness editDisplayMode="table" onEditingCellSave={save} />)
    await type("{Backspace}")
    expect(field().value).toBe("")
    await userEvent.keyboard("{Enter}")
    expect(save.mock.calls[0]![0].value).toBe("")
  })

  it("does not save -0 over 0", async () => {
    const save = vi.fn()
    render(
      <Harness data={zero} editDisplayMode="table" onEditingCellSave={save} />
    )
    await type("-0")
    await userEvent.keyboard("{Enter}")
    expect(save).not.toHaveBeenCalled()
  })
})
