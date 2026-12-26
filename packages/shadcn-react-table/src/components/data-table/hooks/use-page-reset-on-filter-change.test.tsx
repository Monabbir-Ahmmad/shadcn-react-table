import * as React from "react"
import { createRoot } from "react-dom/client"
import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import type { DataTableColumnDef } from "../core/table-types"
import type { DataTableInstance, UseDataTableOptions } from "../core/types"
import { useDataTable } from "../core/use-data-table"

type Person = { id: string; name: string }

const data: Person[] = Array.from({ length: 30 }, (_, i) => ({
  id: String(i),
  name: `name-${i}`,
}))
const columns: DataTableColumnDef<Person>[] = [{ accessorKey: "name" }]

/** A table on its third page (10 rows a page). */
const setup = (options: Partial<UseDataTableOptions<Person>> = {}) =>
  renderHook(() =>
    useDataTable<Person>({
      columns,
      data,
      getRowId: (r) => r.id,
      initialState: { pagination: { pageIndex: 2, pageSize: 10 } },
      ...options,
    })
  ).result

const pageIndex = (table: DataTableInstance<Person>) =>
  table.getState().pagination.pageIndex

describe("usePageResetOnFilterChange", () => {
  it("resets to the first page when a column filter changes", () => {
    const result = setup()
    act(() => result.current.getColumn("name")!.setFilterValue("name"))
    expect(pageIndex(result.current)).toBe(0)
  })

  it("resets to the first page when the global filter changes", () => {
    const result = setup()
    act(() => result.current.setGlobalFilter("name"))
    expect(pageIndex(result.current)).toBe(0)
  })

  it("resets to the first page when the advanced filter changes", () => {
    const result = setup({ enableAdvancedFilter: true })
    act(() =>
      result.current.setAdvancedFilter({
        logic: "and",
        rules: [
          { id: "r", columnId: "name", operator: "contains", value: "1" },
        ],
      })
    )
    expect(pageIndex(result.current)).toBe(0)
  })

  it("resets when the search mode changes during a search only", () => {
    const result = setup()
    act(() => result.current.setGlobalFilterMode("contains"))
    expect(pageIndex(result.current)).toBe(2)

    act(() => result.current.setGlobalFilter("name"))
    act(() => result.current.setPageIndex(2))
    act(() => result.current.setGlobalFilterMode("startsWith"))
    expect(pageIndex(result.current)).toBe(0)
  })

  it("resets for a bigint filter value, and lets the state change after it", () => {
    const result = setup({
      columns: [{ id: "n", accessorFn: (row) => BigInt(row.id) }],
      manualFiltering: true,
    })
    const setFilter = (value: unknown) =>
      act(() => result.current.getColumn("n")!.setFilterValue(value))
    setFilter(1n)
    expect(pageIndex(result.current)).toBe(0)
    act(() => result.current.setPageIndex(2))
    act(() => result.current.setDensity("compact"))
    expect(result.current.getState().density).toBe("compact")
    expect(pageIndex(result.current)).toBe(2)
    setFilter(2n)
    expect(pageIndex(result.current)).toBe(0)
  })

  it("resets when what is in a Set filter value changes", () => {
    const result = setup({ manualFiltering: true })
    const setFilter = (value: unknown) =>
      act(() => result.current.getColumn("name")!.setFilterValue(value))
    setFilter(new Set(["a"]))
    act(() => result.current.setPageIndex(2))
    setFilter(new Set(["a"]))
    expect(pageIndex(result.current)).toBe(2)
    setFilter(new Set(["a", "b"]))
    expect(pageIndex(result.current)).toBe(0)
  })

  it("does not reset on a plain mount or a page change", () => {
    const result = setup()
    expect(pageIndex(result.current)).toBe(2)
    act(() => result.current.setPageIndex(1))
    expect(pageIndex(result.current)).toBe(1)
  })

  it("skips the reset under manual pagination", () => {
    const result = setup({ manualPagination: true, rowCount: 30 })
    act(() => result.current.getColumn("name")!.setFilterValue("name"))
    expect(pageIndex(result.current)).toBe(2)
  })

  it("skips the reset when the consumer opted into native auto-reset", () => {
    const result = setup({ autoResetPageIndex: false })
    act(() => result.current.getColumn("name")!.setFilterValue("name"))
    expect(pageIndex(result.current)).toBe(2)
  })

  describe("StrictMode mount (issue #11)", () => {
    // React only simulates the StrictMode effect remount (mount → cleanup →
    // remount) OUTSIDE act(), so this renders with a raw createRoot — same as
    // a real dev browser — instead of testing-library's act-wrapped helpers.
    let actEnvBefore: unknown

    beforeEach(() => {
      actEnvBefore = (globalThis as Record<string, unknown>)
        .IS_REACT_ACT_ENVIRONMENT
      ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = false
    })

    afterEach(() => {
      ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT =
        actEnvBefore
    })

    it("does not reset the page on StrictMode's double-invoked mount effect", async () => {
      let table!: DataTableInstance<Person>
      function Harness() {
        table = useDataTable<Person>({
          columns,
          data,
          getRowId: (r) => r.id,
          initialState: { pagination: { pageIndex: 2, pageSize: 10 } },
        })
        return null
      }

      const container = document.createElement("div")
      document.body.appendChild(container)
      const root = createRoot(container)
      root.render(
        <React.StrictMode>
          <Harness />
        </React.StrictMode>
      )
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(pageIndex(table)).toBe(2)
      root.unmount()
      container.remove()
    })
  })
})

describe("a filter change that removes the current page", () => {
  /** Page 6 of 6 (5 rows a page), with the pages in the owner's state.
   *  Filtering by "1" leaves 12 rows: 3 pages. */
  const setupControlled = ({
    controlFilters = false,
    ...options
  }: Partial<UseDataTableOptions<Person>> & {
    controlFilters?: boolean
  } = {}) => {
    const asked: number[] = []
    const { result } = renderHook(() => {
      const [pagination, setPagination] = React.useState({
        pageIndex: 5,
        pageSize: 5,
      })
      const [columnFilters, setColumnFilters] = React.useState<
        { id: string; value: unknown }[]
      >([])
      const table = useDataTable<Person>({
        columns,
        data,
        getRowId: (r) => r.id,
        state: { pagination, ...(controlFilters && { columnFilters }) },
        // Resolves the updater against the rendered value, as owners that
        // keep the page in the URL do.
        onPaginationChange: (updater) => {
          const next =
            typeof updater === "function" ? updater(pagination) : updater
          asked.push(next.pageIndex)
          setPagination(next)
        },
        ...(controlFilters && { onColumnFiltersChange: setColumnFilters }),
        ...options,
      })
      return { table, pagination }
    })
    act(() => result.current.table.getColumn("name")!.setFilterValue("1"))
    expect(result.current.table.getFilteredRowModel().rows).toHaveLength(12)
    return { page: result.current.pagination.pageIndex, asked }
  }

  it("goes to the first page with controlled pagination, asking once", () => {
    expect(setupControlled()).toEqual({ page: 0, asked: [0] })
  })

  it("does so with the filters controlled too", () => {
    expect(setupControlled({ controlFilters: true })).toEqual({
      page: 0,
      asked: [0],
    })
  })

  it("goes to the last page when the reset is off", () => {
    const { page } = setupControlled({ autoResetPageIndex: false })
    expect(page).toBe(2)
  })

  it("still clamps the page after a reset, when rows are removed", () => {
    const { result, rerender } = renderHook(
      ({ rows }) => {
        const [pagination, onPaginationChange] = React.useState({
          pageIndex: 5,
          pageSize: 5,
        })
        return useDataTable<Person>({
          columns,
          data: rows,
          getRowId: (r) => r.id,
          state: { pagination },
          onPaginationChange,
        })
      },
      { initialProps: { rows: data } }
    )
    act(() => result.current.getColumn("name")!.setFilterValue("name"))
    expect(pageIndex(result.current)).toBe(0)
    act(() => result.current.setPageIndex(5))
    rerender({ rows: data.slice(0, 12) })
    expect(pageIndex(result.current)).toBe(2)
  })
})
