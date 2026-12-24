import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { DataTable } from "./data-table"
import type { DataTableFilterOption, DataTableInstance } from "./types"
import { useDataTable } from "./use-data-table"

// Vitest globals are off, so Testing Library does not auto-unmount.
afterEach(cleanup)

type Row = { id: string; code: string }

const LIMIT = 100

const makeRows = (count: number): Row[] =>
  Array.from({ length: count }, (_, i) => ({
    id: String(i),
    code: `Code ${String(i).padStart(3, "0")}`,
  }))

function mount(data: Row[], filterSelectOptions?: DataTableFilterOption[]) {
  let instance!: DataTableInstance<Row>
  const columns = [
    {
      accessorKey: "code" as const,
      header: "Code",
      meta: { filterVariant: "autocomplete" as const, filterSelectOptions },
    },
  ]
  function Table() {
    const table = useDataTable<Row>({
      columns,
      data,
      getRowId: (row) => row.id,
      initialState: { showColumnFilters: true },
    })
    instance = table
    return <DataTable table={table} />
  }
  render(<Table />)
  const input = screen.getByLabelText("Filter by Code") as HTMLInputElement
  return {
    table: instance,
    type: (value: string) => fireEvent.change(input, { target: { value } }),
    suggestions: () =>
      Array.from(
        document
          .getElementById(input.getAttribute("list")!)!
          .querySelectorAll("option")
      ).map((option) => option.value),
  }
}

describe("autocomplete suggestions", () => {
  it("lists every value up to the limit, whatever is typed", () => {
    const { type, suggestions } = mount(makeRows(LIMIT))
    expect(suggestions()).toHaveLength(LIMIT)
    type("code 09")
    expect(suggestions()).toHaveLength(LIMIT)
  })

  it("lists the first values of a longer list, and those with the typed text", () => {
    const { type, suggestions } = mount(makeRows(300))
    expect(suggestions()).toHaveLength(LIMIT)
    expect(suggestions()[0]).toBe("Code 000")
    expect(suggestions()).not.toContain("Code 250")
    type("code 25")
    expect(suggestions()).toEqual(
      Array.from({ length: 10 }, (_, i) => `Code 25${i}`)
    )
    type("")
    expect(suggestions()).toHaveLength(LIMIT)
  })

  it("finds a listed option by its label too", () => {
    const options = makeRows(300).map(({ id, code }) => ({
      value: id,
      label: code,
    }))
    const { type, suggestions } = mount(makeRows(3), options)
    type("code 299")
    expect(suggestions()).toEqual(["299"])
  })

  it("does not build the suggestions again when the table is sorted", () => {
    let reads = 0
    const options = makeRows(5).map(({ code }) => ({
      label: code,
      get value() {
        reads++
        return code
      },
    }))
    const { table } = mount(makeRows(5), options)
    expect(reads).toBeGreaterThan(0)
    reads = 0
    act(() => table.setSorting([{ id: "code", desc: true }]))
    expect(reads).toBe(0)
  })
})
