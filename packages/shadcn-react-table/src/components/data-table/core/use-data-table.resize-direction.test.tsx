import { act, cleanup, render } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { toStableInstance } from "../helpers/stable-instance"
import { dt } from "./internal"
import type { DataTableColumnDef } from "./table-types"
import type { DataTableInstance } from "./types"
import { useDataTable } from "./use-data-table"

// Vitest globals are off, so Testing Library does not auto-unmount.
afterEach(cleanup)

type Row = { id: string; name: string }

const data: Row[] = [{ id: "1", name: "Ava" }]
const columns: DataTableColumnDef<Row>[] = [
  { accessorKey: "name", header: "Name" },
]

/** The hook alone. Its component renders on no state change, so the direction
 *  measured later reaches the options through the state listener. */
function mount() {
  let handle!: DataTableInstance<Row>
  function Holder() {
    handle = useDataTable<Row>({
      columns,
      data,
      getRowId: (row) => row.id,
      enableColumnResizing: true,
    })
    return null
  }
  const view = render(<Holder />)
  const table = toStableInstance(handle)
  return {
    table,
    rerender: () => view.rerender(<Holder />),
    /** What TanStack's own resizing reads. */
    resizeDirection: () =>
      table.getColumn("name")!.table.options.columnResizeDirection,
  }
}

describe("the measured resize direction", () => {
  it("is stored in the options once, not on every state change", () => {
    const { table, resizeDirection } = mount()
    const setOptions = vi.spyOn(table, "setOptions")
    act(() => dt(table).setDirection("rtl"))
    expect(resizeDirection()).toBe("rtl")
    expect(setOptions).toHaveBeenCalledTimes(1)
    for (let pageSize = 1; pageSize <= 5; pageSize++) {
      act(() => table.setPageSize(pageSize))
    }
    expect(setOptions).toHaveBeenCalledTimes(1)
    act(() => dt(table).setDirection("ltr"))
    expect(resizeDirection()).toBe("ltr")
    expect(setOptions).toHaveBeenCalledTimes(2)
  })

  it("survives a render of the owner and is put back after being replaced", () => {
    const { table, rerender, resizeDirection } = mount()
    act(() => dt(table).setDirection("rtl"))
    rerender()
    expect(resizeDirection()).toBe("rtl")
    act(() =>
      table.setOptions((prev) => ({ ...prev, columnResizeDirection: "ltr" }))
    )
    act(() => table.setPageSize(5))
    expect(resizeDirection()).toBe("rtl")
  })
})
