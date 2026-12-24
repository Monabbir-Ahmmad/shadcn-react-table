import { cleanup, render, screen } from "@testing-library/react"
import * as React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { nextFrame } from "../../../../test/browser/pointer"
import { DataTable } from "../core/data-table"
import type { DataTableColumnDef } from "../core/table-types"
import type { UseDataTableOptions } from "../core/types"
import { useDataTable } from "../core/use-data-table"

afterEach(cleanup)

type Row = { id: string; name: string; value: string }

const columns: DataTableColumnDef<Row>[] = [
  { accessorKey: "name", header: "Name" },
  { accessorKey: "value", header: "Value" },
]

const makeRows = (count: number): Row[] =>
  Array.from({ length: count }, (_, i) => ({
    id: String(i + 1),
    name: `row-${i + 1}`,
    value: `value-${i + 1}`,
  }))

function Table({
  rows,
  surfaceClassName,
  ...options
}: Partial<UseDataTableOptions<Row>> & {
  rows: Row[]
  surfaceClassName: string
}) {
  const table = useDataTable<Row>({
    columns,
    data: rows,
    getRowId: (row) => row.id,
    enablePagination: false,
    slotProps: { surface: { className: surfaceClassName } },
    ...options,
  })
  return <DataTable table={table} />
}

const surface = () =>
  document.querySelector<HTMLElement>('[data-slot="data-table-surface"]')!

/** Rendered data rows (virtualization spacer rows are aria-hidden). */
const dataRows = () =>
  Array.from(document.querySelectorAll("tbody tr")).filter(
    (tr) => tr.getAttribute("aria-hidden") === null
  )

describe("row virtualization", () => {
  it("renders only a window of rows and follows the scroll", async () => {
    render(
      <Table
        rows={makeRows(1000)}
        enableRowVirtualization
        surfaceClassName="max-h-[400px]"
      />
    )
    await nextFrame()
    expect(dataRows().length).toBeGreaterThan(0)
    expect(dataRows().length).toBeLessThan(60)
    expect(screen.queryByText("row-1000")).toBeNull()

    surface().scrollTop = surface().scrollHeight
    await expect.poll(() => screen.queryByText("row-1000")).not.toBeNull()
    expect(dataRows().length).toBeLessThan(60)
  })

  it("renders rows at a fixed height", async () => {
    render(
      <Table
        rows={makeRows(200)}
        enableRowVirtualization
        rowHeight={48}
        surfaceClassName="max-h-[400px]"
      />
    )
    await nextFrame()
    const row = screen.getByText("row-1").closest("tr")!
    expect(row.getBoundingClientRect().height).toBeCloseTo(48, 0)
  })
})

describe("infinite scroll", () => {
  it("asks for more rows once when the bottom comes into view", async () => {
    const onLoadMore = vi.fn()
    render(
      <Table
        rows={makeRows(50)}
        enableInfiniteScroll
        hasNextPage
        onLoadMore={onLoadMore}
        surfaceClassName="max-h-[300px]"
      />
    )
    await nextFrame()
    expect(onLoadMore).not.toHaveBeenCalled()

    surface().scrollTop = surface().scrollHeight
    // IntersectionObserver checks run in the browser's rendering step; each
    // poll requests a frame so headless Chromium performs one.
    await expect
      .poll(async () => {
        await nextFrame()
        return onLoadMore.mock.calls.length
      })
      .toBe(1)
    await nextFrame()
    await nextFrame()
    expect(onLoadMore).toHaveBeenCalledTimes(1)
  })

  /** Appends `chunk` rows a moment after each `onLoadMore`, with the rows and
   *  `isFetchingNextPage: false` landing in one render, as a query does. */
  function LoadingTable({
    chunk,
    onLoadMore,
  }: {
    chunk: number
    onLoadMore: () => void
  }) {
    const [rows, setRows] = React.useState(() => makeRows(50))
    const [isFetchingNextPage, setIsFetchingNextPage] = React.useState(false)
    const loadMore = React.useCallback(() => {
      onLoadMore()
      setIsFetchingNextPage(true)
      setTimeout(() => {
        setRows((current) => makeRows(current.length + chunk))
        setIsFetchingNextPage(false)
      }, 30)
    }, [chunk, onLoadMore])
    return (
      <Table
        rows={rows}
        enableInfiniteScroll
        hasNextPage={rows.length < 200}
        isFetchingNextPage={isFetchingNextPage}
        onLoadMore={loadMore}
        surfaceClassName="max-h-[300px]"
      />
    )
  }

  /** Lets the pending chunk land and the observer report, a few times over. */
  const settle = async () => {
    for (let i = 0; i < 6; i++) {
      await new Promise((resolve) => setTimeout(resolve, 40))
      await nextFrame()
    }
  }

  it("asks for one chunk when it pushes the bottom out of reach", async () => {
    const onLoadMore = vi.fn()
    render(<LoadingTable chunk={50} onLoadMore={onLoadMore} />)
    await nextFrame()

    surface().scrollTop = surface().scrollHeight
    await expect
      .poll(async () => {
        await nextFrame()
        return dataRows().length
      })
      .toBe(100)
    await settle()
    // The 50 new rows put the bottom far below the threshold.
    expect(onLoadMore).toHaveBeenCalledTimes(1)
    expect(dataRows().length).toBe(100)
  })

  it("asks again when a short chunk leaves the bottom in reach", async () => {
    const onLoadMore = vi.fn()
    render(<LoadingTable chunk={1} onLoadMore={onLoadMore} />)
    await nextFrame()

    surface().scrollTop = surface().scrollHeight
    // One row does not push the bottom past the threshold, so the table
    // keeps asking without another scroll.
    await expect
      .poll(async () => {
        await nextFrame()
        return onLoadMore.mock.calls.length
      })
      .toBeGreaterThanOrEqual(3)
  })

  it("does not repeat a failed load until the user scrolls back", async () => {
    const onLoadMore = vi.fn()
    function FailingTable() {
      const [rows] = React.useState(() => makeRows(50))
      const [isFetchingNextPage, setIsFetchingNextPage] = React.useState(false)
      return (
        <Table
          rows={rows}
          enableInfiniteScroll
          hasNextPage
          isFetchingNextPage={isFetchingNextPage}
          onLoadMore={() => {
            onLoadMore()
            setIsFetchingNextPage(true)
            setTimeout(() => setIsFetchingNextPage(false), 20)
          }}
          surfaceClassName="max-h-[300px]"
        />
      )
    }
    render(<FailingTable />)
    await nextFrame()

    surface().scrollTop = surface().scrollHeight
    await settle()
    expect(onLoadMore).toHaveBeenCalledTimes(1)

    surface().scrollTop = 0
    await settle()
    expect(onLoadMore).toHaveBeenCalledTimes(1)
    surface().scrollTop = surface().scrollHeight
    await settle()
    expect(onLoadMore).toHaveBeenCalledTimes(2)
  })
})
