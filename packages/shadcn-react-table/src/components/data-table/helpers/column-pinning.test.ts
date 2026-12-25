import { act, renderHook } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { DataTableColumnDef } from "../core/table-types"
import type { UseDataTableOptions } from "../core/types"
import { useDataTable } from "../core/use-data-table"
import {
  fromCorePinning,
  getHeaderLeafColumns,
  getHeaderRows,
  getPinSide,
  mapPinningUpdater,
  toCorePinning,
} from "./column-pinning"

describe("column pinning state mappers", () => {
  it("maps left/right to start/end, defaulting missing sides to []", () => {
    expect(toCorePinning({ left: ["a"] })).toEqual({ start: ["a"], end: [] })
    expect(toCorePinning({ left: ["a"], right: ["b"] })).toEqual({
      start: ["a"],
      end: ["b"],
    })
  })

  it("maps start/end back to left/right", () => {
    expect(fromCorePinning({ start: ["a"], end: ["b"] })).toEqual({
      left: ["a"],
      right: ["b"],
    })
    expect(fromCorePinning({})).toEqual({ left: [], right: [] })
  })

  it("translates a value updater", () => {
    const onChange = vi.fn()
    mapPinningUpdater(onChange)({ start: ["x"], end: [] })
    const updater = onChange.mock.calls[0]![0]
    expect(updater({ left: [], right: [] })).toEqual({ left: ["x"], right: [] })
  })

  it("translates a functional updater through the consumer's prev state", () => {
    const onChange = vi.fn()
    mapPinningUpdater(onChange)((prev) => ({
      start: [...prev.start, "y"],
      end: prev.end,
    }))
    const updater = onChange.mock.calls[0]![0]
    expect(updater({ left: ["x"], right: ["z"] })).toEqual({
      left: ["x", "y"],
      right: ["z"],
    })
  })
})

type Row = Record<string, string>

const leaf = (id: string): DataTableColumnDef<Row> => ({
  accessorKey: id,
  header: id,
})
const grouped: DataTableColumnDef<Row>[] = [
  { id: "g1", header: "G1", columns: [leaf("a"), leaf("b"), leaf("c")] },
  leaf("m"),
  { id: "g2", header: "G2", columns: [leaf("y"), leaf("z")] },
]

function setup(
  columnPinning: { left?: string[]; right?: string[] },
  options: Partial<UseDataTableOptions<Row>> = {}
) {
  return renderHook(() =>
    useDataTable<Row>({
      columns: grouped,
      data: [],
      enableColumnPinning: true,
      initialState: { columnPinning },
      ...options,
    })
  ).result.current
}

/** Each row as `column:leaves`, a cell per entry. */
const drawn = (table: ReturnType<typeof setup>) =>
  getHeaderRows(table).map((headers) =>
    headers.map(
      (header) =>
        `${header.column.id}:${getHeaderLeafColumns(header)
          .map((column) => column.id)
          .join("")}`
    )
  )

describe("getHeaderRows", () => {
  it("gives the table's own headers when no header crosses the pinned edge", () => {
    for (const pinning of [
      {},
      // Whole groups, and a group that a column in between splits already.
      { left: ["a", "b", "c"], right: ["y", "z"] },
      { left: ["a", "m"] },
    ]) {
      const table = setup(pinning)
      const own = table.getHeaderGroups().flatMap((group) => group.headers)
      const rows = getHeaderRows(table).flat()
      expect(rows).toHaveLength(own.length)
      expect(rows.every((header, index) => header === own[index])).toBe(true)
    }
    expect(drawn(setup({ left: ["a", "m"] }))[0]).toEqual([
      "g1:a",
      "m:m",
      "g1:bc",
      "g2:yz",
    ])
  })

  it("ends a group's header at the pinned edge on both sides", () => {
    const table = setup({ left: ["a"], right: ["z"] })
    expect(drawn(table)).toEqual([
      ["g1:a", "g1:bc", "m:m", "g2:y", "g2:z"],
      ["a:a", "b:b", "c:c", "m:m", "y:y", "z:z"],
    ])
    const [top, leaves] = getHeaderRows(table)
    expect(top!.map((header) => header.colSpan)).toEqual([1, 2, 1, 1, 1])
    // No two cells of a row share an id, which is their key.
    expect(new Set(top!.map((header) => header.id)).size).toBe(top!.length)
    // The rest of the row, and the columns' own row, are the table's headers.
    expect(top![2]).toBe(table.getHeaderGroups()[0]!.headers[1])
    const ownLeaves = table.getHeaderGroups()[1]!.headers
    expect(leaves!.every((header, i) => header === ownLeaves[i])).toBe(true)
    // Each part is as wide as its own columns.
    const sizes =
      table.getColumn("b")!.getSize() + table.getColumn("c")!.getSize()
    expect(top![1]!.getSize()).toBe(sizes)
  })

  it("gives a group with columns pinned to both sides three parts", () => {
    const table = setup(
      { left: ["a"], right: ["c"] },
      { columns: [grouped[0]!] }
    )
    expect(drawn(table)[0]).toEqual(["g1:a", "g1:b", "g1:c"])
    // Nothing is left between the sides.
    const all = setup(
      { left: ["a"], right: ["b", "c"] },
      { columns: [grouped[0]!] }
    )
    expect(drawn(all)[0]).toEqual(["g1:a", "g1:bc"])
  })

  it("splits every level of nested groups", () => {
    const table = setup(
      { left: ["a"] },
      {
        columns: [
          {
            id: "top",
            header: "Top",
            columns: [
              { id: "in", header: "In", columns: [leaf("a"), leaf("b")] },
              leaf("c"),
            ],
          },
          leaf("m"),
        ],
      }
    )
    expect(drawn(table)).toEqual([
      ["top:a", "top:bc", "m:m"],
      ["in:a", "in:b", "c:c", "m:m"],
      ["a:a", "b:b", "c:c", "m:m"],
    ])
  })

  it("leaves hidden columns out of the parts", () => {
    const table = setup(
      { left: ["a"] },
      {
        initialState: {
          columnPinning: { left: ["a"] },
          columnVisibility: { b: false },
        },
      }
    )
    expect(drawn(table)[0]).toEqual(["g1:a", "g1:c", "m:m", "g2:yz"])
  })

  it("keeps every row whole and each cell on one side, however columns are pinned", () => {
    const nested: DataTableColumnDef<Row>[] = [
      { id: "g1", header: "G1", columns: [leaf("a"), leaf("b"), leaf("c")] },
      {
        id: "top",
        header: "Top",
        columns: [
          { id: "in", header: "In", columns: [leaf("d"), leaf("e")] },
          leaf("f"),
        ],
      },
    ]
    const ids = ["a", "b", "c", "d", "e", "f"]
    const { result } = renderHook(() =>
      useDataTable<Row>({
        columns: nested,
        data: [],
        enableColumnPinning: true,
      })
    )
    const columnsUnder = (headers: ReturnType<typeof getHeaderRows<Row>>[0]) =>
      headers.flatMap((header) =>
        getHeaderLeafColumns(header).map(
          (column) => `${header.column.id}:${column.id}`
        )
      )
    let split = 0
    // Each column unpinned, pinned left or pinned right.
    for (let state = 0; state < 3 ** ids.length; state++) {
      const side = (id: string) => Math.floor(state / 3 ** ids.indexOf(id)) % 3
      act(() =>
        result.current.setColumnPinning({
          start: ids.filter((id) => side(id) === 1),
          end: ids.filter((id) => side(id) === 2),
        })
      )
      const table = result.current
      const own = table.getHeaderGroups()
      getHeaderRows(table).forEach((headers, depth) => {
        // The same columns under the same groups as in the table's own row.
        expect(columnsUnder(headers)).toEqual(columnsUnder(own[depth]!.headers))
        expect(new Set(headers.map((header) => header.id)).size).toBe(
          headers.length
        )
        for (const header of headers) {
          const leaves = getHeaderLeafColumns(header)
          expect(header.colSpan).toBe(leaves.length)
          expect(new Set(leaves.map(getPinSide)).size).toBe(1)
        }
        if (headers.length > own[depth]!.headers.length) split++
      })
    }
    expect(split).toBeGreaterThan(0)
  })
})
