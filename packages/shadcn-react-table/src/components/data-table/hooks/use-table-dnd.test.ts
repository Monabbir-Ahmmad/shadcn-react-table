import type {
  ClientRect,
  CollisionDetection,
  DragEndEvent,
  DroppableContainer,
} from "@dnd-kit/core"
import { act, renderHook } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { GROUP_DROPZONE_ID } from "../components/toolbar/data-table-grouping"
import type { DataTableColumnDef } from "../core/table-types"
import type { DataTableInstance, UseDataTableOptions } from "../core/types"
import { useDataTable } from "../core/use-data-table"
import { SELECTION_COLUMN_ID } from "../injected-columns/selection-column"
import { useTableDnd } from "./use-table-dnd"

const rect = (left: number, top: number, size = 10): ClientRect => ({
  left,
  top,
  width: size,
  height: size,
  right: left + size,
  bottom: top + size,
})

const container = (
  id: string,
  type: string | undefined,
  r: ClientRect
): DroppableContainer =>
  ({
    id,
    key: id,
    data: { current: type ? { type, columnId: id } : undefined },
    disabled: false,
    node: { current: null },
    rect: { current: r },
  }) as unknown as DroppableContainer

// Group zone sits at the origin; one header and one row elsewhere.
const targets = [
  container(GROUP_DROPZONE_ID, "group-zone", rect(0, 0, 100)),
  container("name", "column", rect(200, 0)),
  container("row-1", "row", rect(200, 200)),
]

const detect = (
  collisionDetection: CollisionDetection,
  activeType: "row" | "column",
  at: ClientRect,
  pointer: { x: number; y: number } | null = null,
  containers = targets
) =>
  collisionDetection({
    active: {
      id: "dragged",
      data: { current: { type: activeType, columnId: "dragged" } },
      rect: { current: { initial: at, translated: at } },
    },
    collisionRect: at,
    droppableRects: new Map(containers.map((c) => [c.id, c.rect.current!])),
    droppableContainers: containers,
    pointerCoordinates: pointer,
  } as Parameters<CollisionDetection>[0]).map((c) => c.id)

const setup = (enableRowOrdering = true, canGroup = true) =>
  renderHook(() =>
    useTableDnd({
      dataTable: {
        enableRowOrdering,
        refs: { tableContainerRef: { current: null } },
      },
      getColumn: () => ({ getCanGroup: () => canGroup }),
      getStartVisibleLeafColumns: () => [{ id: "pinned" }],
      getCenterVisibleLeafColumns: () => [{ id: "dragged" }, { id: "name" }],
      getEndVisibleLeafColumns: () => [],
    } as unknown as DataTableInstance)
  ).result.current.collisionDetection

describe("useTableDnd collisionDetection", () => {
  it("keyboard row drag never resolves to the group zone or a header", () => {
    // Positioned right on top of the group zone: without type filtering,
    // closestCenter would pick the zone.
    const ids = detect(setup(), "row", rect(45, 45))
    expect(ids[0]).toBe("row-1")
    expect(ids).not.toContain(GROUP_DROPZONE_ID)
    expect(ids).not.toContain("name")
  })

  it("pointer row drag over the group zone is not captured by it", () => {
    const ids = detect(setup(), "row", rect(45, 45), { x: 50, y: 50 })
    expect(ids[0]).toBe("row-1")
  })

  it("pointer row drag over no row has no target without row ordering", () => {
    const at = rect(45, 45)
    expect(detect(setup(false), "row", at, { x: 50, y: 50 })).toEqual([])
    expect(detect(setup(false), "row", at, { x: 205, y: 205 })).toEqual([
      "row-1",
    ])
  })

  it("keyboard column drag can reach the group zone", () => {
    const ids = detect(setup(), "column", rect(45, 45))
    expect(ids[0]).toBe(GROUP_DROPZONE_ID)
    expect(ids).not.toContain("row-1")
  })

  it("pointer column drag inside the group zone hits only the zone", () => {
    const ids = detect(setup(), "column", rect(195, 0), { x: 50, y: 50 })
    expect(ids).toEqual([GROUP_DROPZONE_ID])
  })

  it("column drag elsewhere resolves to the nearest header, never a row", () => {
    const ids = detect(setup(), "column", rect(200, 150))
    expect(ids[0]).toBe("name")
    expect(ids).not.toContain("row-1")
  })

  it("a column that cannot be grouped never reaches the group zone", () => {
    expect(detect(setup(true, false), "column", rect(45, 45))).toEqual(["name"])
    expect(
      detect(setup(true, false), "column", rect(45, 45), { x: 50, y: 50 })
    ).toEqual(["name"])
  })

  it("column drag never resolves to a pinned column or a column group", () => {
    const containers = [
      ...targets,
      container("pinned", "column", rect(300, 0)),
      container("group", "column", rect(300, 20)),
    ]
    expect(
      detect(setup(true, false), "column", rect(300, 0), null, containers)
    ).toEqual(["name"])
  })
})

describe("useTableDnd column drag over a pinned column", () => {
  // Header cells are measured where they are now, so these have an element.
  const header = (id: string, left: number) => {
    const r = rect(left, 0, 100)
    return {
      ...container(id, "column", r),
      node: { current: { getBoundingClientRect: () => r } },
    } as unknown as DroppableContainer
  }

  it.each([
    { side: "start", direction: "ltr", pinnedOn: "left" },
    { side: "end", direction: "rtl", pinnedOn: "left" },
    { side: "end", direction: "ltr", pinnedOn: "right" },
    { side: "start", direction: "rtl", pinnedOn: "right" },
  ] as const)(
    "has the columns pinned to the $side on the $pinnedOn in a $direction table",
    ({ side, direction, pinnedOn }) => {
      const collisionDetection = renderHook(() =>
        useTableDnd({
          dataTable: {
            direction,
            refs: { tableContainerRef: { current: null } },
          },
          getColumn: () => ({ getCanGroup: () => false }),
          getStartVisibleLeafColumns: () =>
            side === "start" ? [{ id: "pinned" }] : [],
          getCenterVisibleLeafColumns: () => [
            { id: "dragged" },
            { id: "name" },
          ],
          getEndVisibleLeafColumns: () =>
            side === "end" ? [{ id: "pinned" }] : [],
        } as unknown as DataTableInstance)
      ).result.current.collisionDetection
      // The pinned header is at 300 to 400, with the sorted ones beside it.
      const [name, dragged] = pinnedOn === "left" ? [400, 500] : [200, 100]
      const headers = [
        header("pinned", 300),
        header("name", name),
        header("dragged", dragged),
      ]
      // The pointer is on the pinned header, wherever the dragged one is.
      const dropWithMiddleAt = (middle: number) =>
        detect(
          collisionDetection,
          "column",
          rect(middle - 50, 0, 100),
          { x: 350, y: 50 },
          headers
        )
      const [beside, past] = pinnedOn === "left" ? [450, 250] : [250, 450]
      expect(dropWithMiddleAt(beside)[0]).toBe("name")
      // Held: the dragged column is over itself and goes nowhere.
      expect(dropWithMiddleAt(past)).toEqual(["dragged"])
      expect(dropWithMiddleAt(350)).toEqual(["dragged"])
    }
  )
})

type Row = { a: string }
const columns: DataTableColumnDef<Row>[] = ["a", "b", "c", "d"].map((id) => ({
  id,
  accessorFn: (row) => row.a,
}))

describe("useTableDnd column order", () => {
  const drop = (
    options: Partial<UseDataTableOptions<Row>>,
    from: string,
    to: string
  ) => {
    const { result } = renderHook(() => {
      const table = useDataTable<Row>({
        columns,
        data: [{ a: "1" }],
        enableColumnOrdering: true,
        ...options,
      })
      return { table, dnd: useTableDnd(table) }
    })
    act(() =>
      result.current.dnd.handleDragEnd({
        active: container(from, "column", rect(0, 0)),
        over: container(to, "column", rect(0, 0)),
      } as unknown as DragEndEvent)
    )
    return result.current.table.getState().columnOrder
  }

  it("moves a column that the order does not name", () => {
    const initialState = { columnOrder: ["b", "a"] }
    expect(drop({ initialState }, "d", "b")).toEqual(["d", "b", "a", "c"])
    expect(drop({ initialState }, "b", "d")).toEqual(["a", "c", "d", "b"])
  })

  it("keeps hidden and injected columns in their places", () => {
    expect(
      drop(
        {
          enableRowSelection: true,
          initialState: {
            columnOrder: ["b", "a"],
            columnVisibility: { c: false },
          },
        },
        "d",
        "a"
      )
    ).toEqual(["b", "d", "a", SELECTION_COLUMN_ID, "c"])
  })

  it("keeps the ids of columns the table does not have", () => {
    const initialState = { columnOrder: ["gone", "b", "a"] }
    expect(drop({ initialState }, "c", "a")).toEqual([
      "gone",
      "b",
      "c",
      "a",
      "d",
    ])
  })
})
