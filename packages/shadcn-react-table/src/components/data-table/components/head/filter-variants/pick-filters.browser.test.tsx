import { act, cleanup, render, screen } from "@testing-library/react"
import * as React from "react"
import { afterEach, describe, expect, it } from "vitest"
import { userEvent } from "vitest/browser"

import { DataTable } from "../../../core/data-table"
import type { DataTableColumnDef } from "../../../core/table-types"
import type {
  DataTableInstance,
  UseDataTableOptions,
} from "../../../core/types"
import { useDataTable } from "../../../core/use-data-table"

afterEach(cleanup)

type Item = { id: string; n?: number | string | null; s?: string; t?: string }
type Options = Partial<UseDataTableOptions<Item>>

let table!: DataTableInstance<Item>
function Harness({
  onTable,
  ...options
}: Options & { onTable: (table: DataTableInstance<Item>) => void }) {
  const instance = useDataTable<Item>({
    columns: [],
    data: [],
    getRowId: (row) => row.id,
    ...options,
    initialState: { showColumnFilters: true, ...options.initialState },
  })
  onTable(instance)
  return <DataTable table={instance} />
}
const mount = (
  columns: DataTableColumnDef<Item>[],
  data: Item[],
  options: Options = {}
) =>
  render(
    <React.StrictMode>
      <Harness
        columns={columns}
        data={data}
        {...options}
        onTable={(t) => (table = t)}
      />
    </React.StrictMode>
  )
const ids = () => table.getRowModel().rows.map((row) => row.id)
const filterValue = (id: string) =>
  table.getState().columnFilters.find((filter) => filter.id === id)?.value

const other: DataTableColumnDef<Item> = { accessorKey: "t", header: "T" }

describe("range slider filter", () => {
  const slider: DataTableColumnDef<Item> = {
    accessorKey: "n",
    header: "N",
    meta: { filterVariant: "range-slider" },
  }
  const numbers = [10, 20, 30, 40].map((n) => ({ id: String(n), n }))
  const thumbs = () => screen.queryAllByRole("slider")
  const press = async (thumb: number, key: string) => {
    thumbs()[thumb]!.focus()
    await userEvent.keyboard(`{${key}}`)
  }

  it("shows one number field in the modes that compare with one number", async () => {
    mount([slider], numbers)
    expect(thumbs()).toHaveLength(2)
    act(() => table.setColumnFilterMode("n", "lessThan"))
    expect(thumbs()).toHaveLength(0)
    await userEvent.fill(screen.getByLabelText("Filter by N"), "39")
    expect(ids()).toEqual(["10", "20", "30"])
    // The mode menu keeps its place beside the field.
    expect(
      screen.getAllByRole("button", { name: "Change filter mode" })
    ).toHaveLength(1)
  })

  it("names the valueless modes instead of reading them as bounds", () => {
    mount([slider], [...numbers, { id: "blank", n: null }])
    act(() => table.setColumnFilterMode("n", "empty"))
    expect(ids()).toEqual(["blank"])
    expect(document.querySelector("thead")!.textContent).toContain("Empty")
    expect(document.querySelector("thead")!.textContent).not.toContain("NaN")
  })

  it("leaves the end that was not touched open", async () => {
    mount(
      [slider, other],
      [
        { id: "a1", n: 10, t: "a" },
        { id: "a2", n: 100, t: "a" },
        { id: "b1", n: 1000, t: "b" },
      ],
      { initialState: { columnFilters: [{ id: "t", value: "a" }] } }
    )
    await press(0, "ArrowRight")
    expect(ids()).toEqual(["a2"])
    expect(filterValue("n")).toEqual([11, ""])
    act(() => table.getColumn("t")!.setFilterValue(undefined))
    expect(ids()).toEqual(["a2", "b1"])
    // Back at the end of the slider: no limit there either.
    await press(0, "ArrowLeft")
    expect(filterValue("n")).toBeUndefined()
  })

  it("keeps a picked end that another filter puts out of reach", async () => {
    mount([slider], numbers, {
      initialState: { columnFilters: [{ id: "n", value: [15, 60] }] },
    })
    expect(thumbs()[1]!.getAttribute("aria-valuenow")).toBe("40")
    await press(0, "ArrowRight")
    expect(filterValue("n")).toEqual([16, 60])
  })

  it("runs over the column's numbers, not its blank cells", () => {
    mount(
      [slider],
      [500, 900, null, "", " ", Infinity].map((n, i) => ({ id: `${i}`, n }))
    )
    expect(thumbs()[0]!.getAttribute("aria-valuemin")).toBe("500")
    expect(thumbs()[0]!.getAttribute("aria-valuemax")).toBe("900")
  })
})

describe("select filters", () => {
  const field = (filterVariant: "select" | "multi-select") =>
    ({
      accessorKey: "s",
      header: "S",
      meta: { filterVariant },
    }) satisfies DataTableColumnDef<Item>
  const options = () =>
    screen.queryAllByRole("option").map((option) => option.textContent)

  it("finds and names an option by its label", async () => {
    mount(
      [
        {
          accessorKey: "s",
          header: "S",
          meta: {
            filterVariant: "multi-select",
            filterSelectOptions: [
              { label: "Alice Smith", value: "u_1" },
              { label: "Bob Jones", value: "u_2" },
            ],
          },
        },
      ],
      [
        { id: "1", s: "u_1" },
        { id: "2", s: "u_2" },
      ]
    )
    const trigger = screen.getByRole("button", { name: "Filter by S" })
    await userEvent.click(trigger)
    await userEvent.type(screen.getByPlaceholderText("Search"), "Bob")
    expect(options()).toEqual(["Bob Jones1"])
    await userEvent.click(screen.getByRole("option"))
    expect(ids()).toEqual(["2"])
    expect(trigger.textContent).toBe("1Bob Jones")
  })

  // Another filter leaves no row with the picked value.
  const lost = (value: unknown): Options => ({
    initialState: {
      columnFilters: [
        { id: "s", value },
        { id: "t", value: "b" },
      ],
    },
  })
  const rows: Item[] = [
    { id: "1", s: "x", t: "a" },
    { id: "2", s: "y", t: "b" },
  ]

  it("keeps a picked value in the list, so it can be unticked", async () => {
    mount([field("multi-select"), other], rows, lost(["x"]))
    expect(ids()).toEqual([])
    await userEvent.click(screen.getByRole("button", { name: "Filter by S" }))
    expect(options()).toEqual(["x0", "y1"])
    await userEvent.click(screen.getByRole("option", { name: /^x/ }))
    expect(ids()).toEqual(["2"])
  })

  it("shows the picked value in a select", () => {
    mount([field("select"), other], rows, lost("x"))
    expect(
      screen.getByRole("combobox", { name: "Filter by S" }).textContent
    ).toBe("x")
  })
})
