import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import * as React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { DataTable } from "../../core/data-table"
import type { DataTableInstance, UseDataTableOptions } from "../../core/types"
import { useDataTable } from "../../core/use-data-table"

type OnOpenChange = (
  open: boolean,
  details: { reason: string; event: Event }
) => void

// A dialog that closes like shadcn's Base UI one: the root is told why, and
// the content has no props for it.
vi.mock("@workspace/ui/components/dialog", () => ({
  Dialog: ({
    onOpenChange,
    children,
  }: {
    onOpenChange: OnOpenChange
    children: React.ReactNode
  }) => {
    const close = (reason: string) => (event: React.SyntheticEvent) =>
      onOpenChange(false, { reason, event: event.nativeEvent })
    return (
      <div
        onKeyDown={(event) => {
          if (event.key === "Escape") close("escape-key")(event)
        }}
      >
        <button onClick={close("outside-press")}>Backdrop</button>
        <button onClick={close("close-press")}>Close</button>
        {children}
      </div>
    )
  },
  DialogContent: ({ children }: React.ComponentProps<"div">) => (
    <div role="dialog">{children}</div>
  ),
  DialogHeader: "div",
  DialogFooter: "div",
  DialogTitle: "h2",
}))

// A select that behaves like shadcn's Base UI one: it reports a pick of the
// current value too, and closes after each pick. Its open state may be
// controlled or not.
vi.mock("@workspace/ui/components/select", () => {
  const Context = React.createContext<{
    open: boolean
    onOpenChange: OnOpenChange
    onValueChange: (value: string) => void
  }>(null!)
  return {
    Select: ({
      open: openProp,
      onOpenChange,
      onValueChange,
      children,
    }: {
      open?: boolean
      onOpenChange?: OnOpenChange
      onValueChange: (value: string) => void
      children: React.ReactNode
    }) => {
      const [ownOpen, setOwnOpen] = React.useState(false)
      const change: OnOpenChange = (next, details) => {
        setOwnOpen(next)
        onOpenChange?.(next, details)
      }
      return (
        <Context
          value={{
            open: openProp ?? ownOpen,
            onOpenChange: change,
            onValueChange,
          }}
        >
          {children}
        </Context>
      )
    },
    SelectTrigger: (props: React.ComponentProps<"button">) => {
      const { open, onOpenChange } = React.useContext(Context)
      return (
        <button
          role="combobox"
          aria-expanded={open}
          onClick={(event) =>
            onOpenChange(!open, {
              reason: "trigger-press",
              event: event.nativeEvent,
            })
          }
          {...props}
        />
      )
    },
    SelectValue: () => null,
    SelectContent: ({ children }: { children: React.ReactNode }) => {
      const { open, onOpenChange } = React.useContext(Context)
      return open ? (
        <div
          role="listbox"
          onKeyDown={(event) => {
            if (event.key !== "Escape") return
            onOpenChange(false, {
              reason: "escape-key",
              event: event.nativeEvent,
            })
          }}
        >
          {children}
        </div>
      ) : null
    },
    SelectItem: ({
      value,
      children,
    }: {
      value: string
      children: React.ReactNode
    }) => {
      const { onOpenChange, onValueChange } = React.useContext(Context)
      return (
        <div
          role="option"
          onClick={(event) => {
            onValueChange(value)
            onOpenChange(false, {
              reason: "item-press",
              event: event.nativeEvent,
            })
          }}
        >
          {children}
        </div>
      )
    },
  }
})

afterEach(cleanup)

type Person = { id: string; name: string; active: boolean }

let table!: DataTableInstance<Person>
const onTable = (instance: DataTableInstance<Person>) => {
  table = instance
}

function Harness(options: Partial<UseDataTableOptions<Person>>) {
  const instance = useDataTable<Person>({
    columns: [
      { accessorKey: "name", header: "Name" },
      {
        accessorKey: "active",
        header: "Active",
        meta: {
          editVariant: "select",
          editSelectOptions: [
            { label: "Yes", value: "true" },
            { label: "No", value: "false" },
          ],
        },
      },
    ],
    data: [{ id: "1", name: "Mason", active: true }],
    getRowId: (row) => row.id,
    enableEditing: true,
    ...options,
  })
  onTable(instance)
  return <DataTable table={instance} />
}

describe("edit dialog on a Base UI shadcn setup", () => {
  const openDialog = () => {
    render(<Harness editDisplayMode="modal" />)
    act(() => table.beginRowEdit(table.getRow("1")))
  }
  const change = () =>
    fireEvent.change(screen.getByDisplayValue("Mason"), {
      target: { value: "Max" },
    })
  const press = (name: string) => fireEvent.click(screen.getByText(name))
  const isOpen = () => screen.queryByRole("dialog") != null

  it("keeps changes on a press outside, and closes without any", () => {
    openDialog()
    change()
    press("Backdrop")
    expect(screen.getByDisplayValue("Max")).toBeTruthy()
    fireEvent.change(screen.getByDisplayValue("Max"), {
      target: { value: "Mason" },
    })
    press("Backdrop")
    expect(isOpen()).toBe(false)
  })

  it("still closes with changes on Close, Cancel and Escape", () => {
    openDialog()
    change()
    press("Close")
    expect(isOpen()).toBe(false)

    act(() => table.beginRowEdit(table.getRow("1")))
    change()
    press("Cancel")
    expect(isOpen()).toBe(false)

    act(() => table.beginRowEdit(table.getRow("1")))
    change()
    fireEvent.keyDown(screen.getByDisplayValue("Max"), { key: "Escape" })
    expect(isOpen()).toBe(false)
  })
})

describe("select editor of a cell on a Base UI shadcn setup", () => {
  const save = vi.fn()
  const openList = () => {
    save.mockClear()
    render(<Harness onEditingCellSave={({ value }) => save(value)} />)
    act(() => table.setEditingCell({ rowId: "1", columnId: "active" }))
    fireEvent.click(screen.getByRole("combobox", { name: "Active" }))
  }
  const isEditing = () => table.getState().editingCell != null

  it("leaves without saving when the current value is picked again", async () => {
    openList()
    fireEvent.click(screen.getByRole("option", { name: "Yes" }))
    await waitFor(() => expect(isEditing()).toBe(false))
    expect(save).not.toHaveBeenCalled()
  })

  it("closes the list on Escape, then the editor", async () => {
    openList()
    fireEvent.keyDown(screen.getByRole("option", { name: "Yes" }), {
      key: "Escape",
    })
    expect(screen.queryByRole("listbox")).toBeNull()
    expect(isEditing()).toBe(true)
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Active" }), {
      key: "Escape",
    })
    await waitFor(() => expect(isEditing()).toBe(false))
    expect(save).not.toHaveBeenCalled()
  })

  it("saves another value", async () => {
    openList()
    fireEvent.click(screen.getByRole("option", { name: "No" }))
    await waitFor(() => expect(isEditing()).toBe(false))
    expect(save.mock.calls).toEqual([["false"]])
  })
})
