import type { Announcements } from "@dnd-kit/core"
import { renderHook } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { defaultLocalization } from "../core/localization"
import type { DataTableColumnDef } from "../core/table-types"
import type { UseDataTableOptions } from "../core/types"
import { useDataTable } from "../core/use-data-table"
import { GROUP_DROPZONE_ID } from "../components/toolbar/data-table-grouping"
import { SELECTION_COLUMN_ID } from "../injected-columns/selection-column"
import { recordRowDrop } from "../helpers/can-drop-row"
import { useDragAnnouncements } from "./use-drag-announcements"

type Person = { id: string; name: string; age: number }

const columns: DataTableColumnDef<Person>[] = [
  { accessorKey: "name", header: "Name" },
  { accessorKey: "age", header: "Age" },
]

const a: Person = { id: "a", name: "Ann", age: 1 }
const b: Person = { id: "b", name: "Bob", age: 2 }

function setup(
  data: Person[],
  options: Partial<UseDataTableOptions<Person>> = {}
) {
  return renderHook(
    ({ data }: { data: Person[] }) => {
      const table = useDataTable<Person>({
        columns,
        data,
        getRowId: (row) => row.id,
        ...options,
      })
      return useDragAnnouncements(table)
    },
    { initialProps: { data } }
  )
}

const item = (id: string, type?: string, data?: object) => ({
  id,
  data: { current: type ? { type, ...data } : undefined },
  rect: { current: { initial: null, translated: null } },
})

// Only `id` and `data.current` are read by the announcements.
const args = (
  active: ReturnType<typeof item>,
  over?: ReturnType<typeof item>
) =>
  ({ active, over: over ?? null }) as unknown as Parameters<
    NonNullable<Announcements["onDragOver"]>
  >[0]

describe("useDragAnnouncements", () => {
  it("names columns by their header label", () => {
    const { result } = setup([a, b])
    const { announcements: ann } = result.current
    expect(ann.onDragStart!(args(item("name", "column")))).toBe(
      defaultLocalization.dragStart("Name")
    )
    expect(
      ann.onDragOver!(args(item("name", "column"), item("age", "column")))
    ).toBe(defaultLocalization.dragOver("Name", "Age"))
    expect(
      ann.onDragEnd!(args(item("name", "column"), item("age", "column")))
    ).toBe(defaultLocalization.dragEnd("Name", "Age"))
    expect(ann.onDragCancel!(args(item("age", "column")))).toBe(
      defaultLocalization.dragCancel("Age")
    )
  })

  it("names rows by position and follows the current row order", () => {
    const { result, rerender } = setup([a, b])
    expect(
      result.current.announcements.onDragStart!(args(item("b", "row")))
    ).toBe(defaultLocalization.dragStart("Row 2"))

    rerender({ data: [b, a] })
    expect(
      result.current.announcements.onDragStart!(args(item("b", "row")))
    ).toBe(defaultLocalization.dragStart("Row 1"))
  })

  it("falls back to the raw id for unknown ids or no type", () => {
    const { result } = setup([a, b])
    const { announcements: ann } = result.current
    expect(ann.onDragStart!(args(item("nope", "column")))).toBe(
      defaultLocalization.dragStart("nope")
    )
    expect(ann.onDragStart!(args(item("name")))).toBe(
      defaultLocalization.dragStart("name")
    )
    expect(ann.onDragStart!(args(item("zzz", "row")))).toBe(
      defaultLocalization.dragStart("zzz")
    )
  })

  it("announces a cancel when dropped over nothing", () => {
    const { result } = setup([a, b])
    const { announcements: ann } = result.current
    expect(ann.onDragEnd!(args(item("name", "column")))).toBe(
      defaultLocalization.dragCancel("Name")
    )
    expect(ann.onDragOver!(args(item("name", "column")))).toBeUndefined()
  })

  it.each<{
    name: string
    options: Partial<UseDataTableOptions<Person>>
    // The target of the drop that changes nothing.
    over: ReturnType<typeof item>
    // What a screen reader hears while the row is over it: that the row
    // cannot be dropped there, or nothing for the table's own drop target.
    overText: string | undefined
  }>([
    {
      name: "a row that canDropRow refuses",
      options: {
        enableRowOrdering: true,
        rowDragMode: "row",
        canDropRow: (_row, target) => target.id !== "b",
      },
      over: item("b", "row", { rowId: "b", tableKey: "k" }),
      overText: defaultLocalization.dragOverRefused(
        defaultLocalization.dragRowLabel(1),
        defaultLocalization.dragRowLabel(2)
      ),
    },
    {
      name: "a row of a table that cannot reorder its rows",
      options: { enableRowOrdering: false, enableRowDragging: true },
      over: item("b", "row", { rowId: "b", tableKey: "k" }),
      overText: defaultLocalization.dragOverRefused(
        defaultLocalization.dragRowLabel(1),
        defaultLocalization.dragRowLabel(2)
      ),
    },
    {
      name: "the drop target of its own table",
      options: { enableRowOrdering: true },
      over: item("k::table", "table", { tableKey: "k" }),
      overText: undefined,
    },
  ])(
    "announces a cancel for a row dropped on $name",
    ({ options, over, overText }) => {
      const { result } = setup([a, b], options)
      const { announcements: ann } = result.current
      const first = defaultLocalization.dragRowLabel(1)
      const dragged = item("a", "row", { rowId: "a", tableKey: "k" })

      expect(ann.onDragEnd!(args(dragged, over))).toBe(
        defaultLocalization.dragCancel(first)
      )
      expect(ann.onDragOver!(args(dragged, over))).toBe(overText)
      // A drop on the row itself is a drop in place.
      expect(
        ann.onDragEnd!(
          args(dragged, item("a", "row", { rowId: "a", tableKey: "k" }))
        )
      ).toBe(defaultLocalization.dragEnd(first, first))
      // A drop on another table is that table's business: it is no cancelled
      // drag, and a table that has no name is not called by its drag id.
      const other = item("t2::table", "table", { tableKey: "t2" })
      expect(ann.onDragEnd!(args(dragged, other))).toBeUndefined()
    }
  )

  it("announces a drop as made when the drop itself changes what canDropRow answers", () => {
    // dnd-kit builds the end text after the drop handler has run.
    let moved = false
    const { result } = setup([a, b], {
      enableRowOrdering: true,
      rowDragMode: "row",
      canDropRow: () => !moved,
    })
    const { announcements: ann } = result.current
    const first = defaultLocalization.dragRowLabel(1)
    const second = defaultLocalization.dragRowLabel(2)
    const dragged = item("a", "row", { rowId: "a", tableKey: "k" })
    const over = item("b", "row", { rowId: "b", tableKey: "k" })

    expect(ann.onDragOver!(args(dragged, over))).toBe(
      defaultLocalization.dragOver(first, second)
    )
    moved = true
    expect(ann.onDragEnd!(args(dragged, over))).toBe(
      defaultLocalization.dragEnd(first, second)
    )
    // The answer belongs to that drag only: the next one is asked again.
    ann.onDragStart!(args(dragged))
    expect(ann.onDragEnd!(args(dragged, over))).toBe(
      defaultLocalization.dragCancel(first)
    )
  })

  it("announces what the drop handler did, even when canDropRow changed its answer during the drag", () => {
    const { result } = renderHook(() => {
      const table = useDataTable<Person>({
        columns,
        data: [a, b],
        getRowId: (row) => row.id,
        enableRowOrdering: true,
        rowDragMode: "row",
      })
      return { table, accessibility: useDragAnnouncements(table) }
    })
    const { table, accessibility } = result.current
    const ann = accessibility.announcements
    const first = defaultLocalization.dragRowLabel(1)
    const second = defaultLocalization.dragRowLabel(2)
    const dragged = item("a", "row", { rowId: "a", tableKey: "k" })
    const over = item("b", "row", { rowId: "b", tableKey: "k" })

    // Allowed while hovered, refused by the drop handler (the data changed).
    ann.onDragStart!(args(dragged))
    expect(ann.onDragOver!(args(dragged, over))).toBe(
      defaultLocalization.dragOver(first, second)
    )
    recordRowDrop(table, "a", "b", false)
    expect(ann.onDragEnd!(args(dragged, over))).toBe(
      defaultLocalization.dragCancel(first)
    )

    // And the other way round.
    ann.onDragStart!(args(dragged))
    recordRowDrop(table, "a", "b", true)
    expect(ann.onDragEnd!(args(dragged, over))).toBe(
      defaultLocalization.dragEnd(first, second)
    )
  })

  it("provides the localized screen-reader instructions of the handles", () => {
    const { result } = setup([a, b])
    expect(result.current.screenReaderInstructions.draggable).toBe(
      defaultLocalization.dragInstructions
    )
    // Rows dragged by themselves carry their own instructions on their cells,
    // so the shared ones stay those of the handles.
    const { result: rowMode } = setup([a, b], {
      enableRowOrdering: true,
      rowDragMode: "row",
    })
    expect(rowMode.current.screenReaderInstructions.draggable).toBe(
      defaultLocalization.dragInstructions
    )
  })

  it("numbers rows across pages", () => {
    const people = Array.from({ length: 15 }, (_, i) => ({
      id: `p${i + 1}`,
      name: `P${i + 1}`,
      age: i,
    }))
    const { result } = renderHook(() => {
      const table = useDataTable<Person>({
        columns,
        data: people,
        getRowId: (row) => row.id,
        initialState: { pagination: { pageIndex: 1, pageSize: 10 } },
      })
      return useDragAnnouncements(table)
    })
    expect(
      result.current.announcements.onDragStart!(args(item("p11", "row")))
    ).toBe(defaultLocalization.dragStart("Row 11"))
  })

  it("names an injected column by what it does", () => {
    const { result } = setup([a, b], { enableRowSelection: true })
    const { announcements: ann } = result.current
    expect(
      ann.onDragOver!(
        args(item("name", "column"), item(SELECTION_COLUMN_ID, "column"))
      )
    ).toBe(defaultLocalization.dragOver("Name", defaultLocalization.selectRow))
  })

  it("names a pinned row of another page by its first cell", () => {
    const { result } = setup([a, b], {
      enableRowPinning: true,
      initialState: {
        pagination: { pageIndex: 1, pageSize: 1 },
        rowPinning: { top: ["a"], bottom: [] },
      },
    })
    const { announcements: ann } = result.current
    expect(ann.onDragOver!(args(item("b", "row"), item("a", "row")))).toBe(
      defaultLocalization.dragOver(defaultLocalization.dragRowLabel(2), "Ann")
    )
  })

  it("names a drop zone by its label", () => {
    const { result } = setup([a, b])
    const { announcements: ann } = result.current
    const zone = item("zone::trash", "zone", { zoneId: "trash", label: "Bin" })
    expect(ann.onDragOver!(args(item("a", "row"), zone))).toBe(
      defaultLocalization.dragOver(defaultLocalization.dragRowLabel(1), "Bin")
    )
  })

  it("names the group drop zone by the grouping it would make", () => {
    const { result } = setup([a, b])
    const { announcements: ann } = result.current
    const zone = item(GROUP_DROPZONE_ID, "group-zone")
    expect(ann.onDragOver!(args(item("name", "column"), zone))).toBe(
      defaultLocalization.dragOver(
        "Name",
        defaultLocalization.groupByColumn("Name")
      )
    )
    expect(ann.onDragEnd!(args(item("name", "column"), zone))).toBe(
      defaultLocalization.dragEnd(
        "Name",
        defaultLocalization.groupByColumn("Name")
      )
    )
  })
})
