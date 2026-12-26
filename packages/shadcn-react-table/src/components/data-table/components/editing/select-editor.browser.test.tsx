import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cdp, userEvent } from "vitest/browser"

import { DataTable } from "../../core/data-table"
import type { DataTableInstance, UseDataTableOptions } from "../../core/types"
import { useDataTable } from "../../core/use-data-table"

afterEach(cleanup)

type Person = { id: string; name: string; city: string }

const people: Person[] = [
  { id: "1", name: "Mason", city: "Oslo" },
  { id: "2", name: "Lily", city: "Rome" },
]

const save = vi.fn()
beforeEach(() => save.mockClear())

let table!: DataTableInstance<Person>
const onTable = (instance: DataTableInstance<Person>) => {
  table = instance
}

function Harness(options: Partial<UseDataTableOptions<Person>>) {
  const instance = useDataTable<Person>({
    columns: [
      { accessorKey: "name", header: "Name" },
      {
        accessorKey: "city",
        header: "City",
        meta: {
          editVariant: "select",
          editSelectOptions: ["Oslo", "Rome", "Nowhere"].map((city) => ({
            label: city,
            value: city,
          })),
          validate: (value) => (value === "Nowhere" ? "Not a city" : undefined),
        },
      },
    ],
    data: people,
    getRowId: (row) => row.id,
    enableEditing: true,
    editDisplayMode: "cell",
    onEditingCellSave: ({ value }) => save(value),
    ...options,
  })
  onTable(instance)
  return (
    <>
      <DataTable table={instance} />
      <button type="button">Outside</button>
    </>
  )
}

const trigger = () => document.querySelector('tbody [role="combobox"]')
const list = () => screen.queryByRole("listbox")
const option = (name: string) => screen.getByRole("option", { name })

/** Long enough for the list to give the focus back and for a late event to
 *  show. */
const settle = () =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, 60)))

async function openEditor(options?: Parameters<typeof Harness>[0]) {
  render(<Harness {...options} />)
  await userEvent.click(screen.getByRole("button", { name: "Oslo" }))
  await expect.poll(() => document.activeElement === trigger()).toBe(true)
}

async function openList() {
  await userEvent.click(trigger()!)
  await expect.poll(list).not.toBeNull()
  await settle()
}

const expectLeft = async () => {
  await expect.poll(trigger).toBeNull()
  expect(table.getState().editingCell).toBeNull()
  expect(save).not.toHaveBeenCalled()
}

let release: (() => Promise<unknown>) | undefined
afterEach(async () => {
  await release?.()
  release = undefined
})

/** Presses the mouse on an element and holds it until `release`. With no
 *  release it is what the page sees of a press whose release went to a native
 *  dialog or to another window. */
async function pressAndHold(el: Element) {
  // The test page is a frame, drawn smaller than its size.
  const frame = window.frameElement!.getBoundingClientRect()
  const scale = frame.width / window.innerWidth
  const rect = el.getBoundingClientRect()
  const point = {
    x: frame.left + (rect.left + rect.width / 2) * scale,
    y: frame.top + (rect.top + rect.height / 2) * scale,
    button: "left",
    clickCount: 1,
  } as const
  const send = (
    type: "mouseMoved" | "mousePressed" | "mouseReleased",
    buttons: number
  ) => cdp().send("Input.dispatchMouseEvent", { ...point, type, buttons })
  await send("mouseMoved", 0)
  await send("mousePressed", 1)
  release = () => send("mouseReleased", 0)
}

describe("select editor of a cell", () => {
  it("closes the list on Escape, then the editor", async () => {
    await openEditor()
    await openList()
    await userEvent.keyboard("{Escape}")
    await expect.poll(list).toBeNull()
    await settle()
    expect(document.activeElement).toBe(trigger())
    await userEvent.keyboard("{Escape}")
    await expectLeft()
    // The keyboard goes on from the cell.
    await settle()
    expect(document.activeElement?.closest("td")?.dataset.columnId).toBe("city")
  })

  it("leaves with Escape while the grid's own keys are off", async () => {
    await openEditor({ enableKeyboardNavigation: false })
    await userEvent.keyboard("{Escape}")
    await expectLeft()
  })

  it("keeps full screen on the Escape that leaves the editor", async () => {
    await openEditor({ initialState: { isFullscreen: true } })
    await userEvent.keyboard("{Escape}")
    await expectLeft()
    expect(table.getState().isFullscreen).toBe(true)
  })

  it("leaves when the current value is picked again", async () => {
    await openEditor()
    await openList()
    await userEvent.click(option("Oslo"))
    await expectLeft()
  })

  it("leaves when the list is closed with a press outside", async () => {
    await openEditor()
    await openList()
    fireEvent.pointerDown(document.body, { pointerType: "mouse" })
    fireEvent.pointerUp(document.body, { pointerType: "mouse" })
    await expectLeft()
  })

  it("leaves when the user tabs or clicks away", async () => {
    await openEditor()
    await userEvent.keyboard("{Tab}")
    await expectLeft()
    await userEvent.click(screen.getByRole("button", { name: "Oslo" }))
    await userEvent.click(screen.getByRole("button", { name: "Outside" }))
    await expectLeft()
  })

  it.each([
    ["another value", ["{ArrowDown}", "{Enter}"], ["Rome"]],
    ["the current value", ["{Enter}"], []],
  ])("keeps the focus in the cell: %s", async (_, keys, saved) => {
    await openEditor()
    await userEvent.keyboard("{Enter}")
    await expect.poll(list).not.toBeNull()
    await settle()
    for (const key of keys) {
      await userEvent.keyboard(key)
      await settle()
    }
    await expect.poll(trigger).toBeNull()
    expect(save.mock.calls.flat()).toEqual(saved)
    await settle()
    expect(document.activeElement?.closest("td")?.dataset.columnId).toBe("city")
    await userEvent.keyboard("{ArrowLeft}")
    expect(document.activeElement?.closest("td")?.dataset.columnId).toBe("name")
  })

  it("saves a pick once and leaves", async () => {
    await openEditor()
    await openList()
    await userEvent.click(option("Rome"))
    await expect.poll(trigger).toBeNull()
    await settle()
    expect(save.mock.calls).toEqual([["Rome"]])
  })

  it("stays with its message after an invalid pick, until it is left", async () => {
    await openEditor()
    await openList()
    await userEvent.click(option("Nowhere"))
    await expect.poll(list).toBeNull()
    await settle()
    expect(screen.getByText("Not a city")).toBeTruthy()
    expect(document.activeElement).toBe(trigger())
    await userEvent.keyboard("{Tab}")
    await expectLeft()
  })

  it("stays open when it was opened from the cell menu", async () => {
    render(<Harness enableCellActions />)
    await userEvent.click(screen.getByText("Oslo"), { button: "right" })
    await userEvent.click(await screen.findByRole("menuitem", { name: "Edit" }))
    await settle()
    expect(trigger()).not.toBeNull()
  })
})

describe("pressing something else while an editor is open", () => {
  // A row is higher while it holds an editor, so the ones below move.
  const many: Person[] = Array.from({ length: 5 }, (_, i) => ({
    id: String(i + 1),
    name: `name-${i + 1}`,
    city: ["Oslo", "Rome", "Bern", "Kyiv", "Lima"][i]!,
  }))
  const cell = (name: string) => screen.getByRole("button", { name })
  const edited = () => table.getState().editingCell

  /** A click where the element is, as the browser does it: the release lands
   *  on what is there by then. */
  const clickAt = (el: Element) => userEvent.click(el, { force: true })

  describe.each(["comfortable", "compact"] as const)("%s", (density) => {
    it.each(["name", "city"] as const)(
      "opens the pressed cell of a row below (from %s)",
      async (columnId) => {
        render(<Harness data={many} initialState={{ density }} />)
        const labels = many.map((person) => person[columnId])
        for (const [index, label] of labels.entries()) {
          await clickAt(cell(label))
          await settle()
          expect(edited()).toEqual({ rowId: many[index]!.id, columnId })
        }
        expect(save).not.toHaveBeenCalled()
      }
    )
  })

  it.each(["name-1", "Oslo"])(
    "works a button under the table (from %s)",
    async (label) => {
      render(
        <Harness
          data={many}
          initialState={{
            density: "compact",
            pagination: { pageIndex: 0, pageSize: 2 },
          }}
        />
      )
      await clickAt(cell(label))
      await settle()
      await clickAt(screen.getByRole("button", { name: "Go to next page" }))
      await settle()
      expect(table.getState().pagination.pageIndex).toBe(1)
      expect(edited()).toBeNull()
    }
  )

  it("saves a text once and opens the pressed cell", async () => {
    render(<Harness data={many} />)
    await clickAt(cell("name-1"))
    await settle()
    await userEvent.keyboard("x")
    await clickAt(cell("name-2"))
    await settle()
    expect(edited()).toEqual({ rowId: "2", columnId: "name" })
    expect(save.mock.calls).toEqual([["name-1x"]])
  })

  it("keeps the editor while the press lasts", async () => {
    render(<Harness data={many} />)
    await clickAt(cell("Oslo"))
    await settle()
    const target = cell("Rome")
    const init = { bubbles: true, cancelable: true, button: 0 }
    target.dispatchEvent(new MouseEvent("mousedown", init))
    act(() => target.focus())
    await settle()
    expect(edited()).toEqual({ rowId: "1", columnId: "city" })
    target.dispatchEvent(new MouseEvent("mouseup", init))
    await expectLeft()
  })

  it("keeps the editor when a modifier key goes down during the press", async () => {
    render(<Harness data={many} />)
    await clickAt(cell("name-1"))
    await settle()
    await userEvent.keyboard("x")
    await pressAndHold(cell("name-3"))
    await settle()
    // The Shift of a Shift click, a moment late.
    await userEvent.keyboard("{Shift>}")
    await settle()
    const during = edited()
    await release?.()
    release = undefined
    await userEvent.keyboard("{/Shift}")
    await settle()
    expect(during).toEqual({ rowId: "1", columnId: "name" })
    expect(edited()).toEqual({ rowId: "3", columnId: "name" })
    expect(save.mock.calls).toEqual([["name-1x"]])
  })
})

describe("a press whose release never reaches the page", () => {
  const cell = (name: string) => screen.getByRole("button", { name })
  const edited = () => table.getState().editingCell

  /** Opens the Name editor of the first row and types in it. */
  async function openNameEditor() {
    render(<Harness />)
    await userEvent.click(cell("Mason"))
    await settle()
    await userEvent.keyboard("x")
    return screen.getByDisplayValue("Masonx")
  }

  it("saves once and closes on Enter", async () => {
    await pressAndHold(await openNameEditor())
    await userEvent.keyboard("{Enter}")
    await settle()
    expect(edited()).toBeNull()
    expect(save.mock.calls).toEqual([["Masonx"]])
  })

  it("closes without a save on Escape", async () => {
    await pressAndHold(await openNameEditor())
    await userEvent.keyboard("{Escape}")
    await settle()
    expect(edited()).toBeNull()
    expect(save).not.toHaveBeenCalled()
    expect(cell("Mason")).toBeTruthy()
  })

  it("closes the editor that was left once the pointer moves again", async () => {
    await openNameEditor()
    await pressAndHold(screen.getByRole("button", { name: "Outside" }))
    await settle()
    // Still the press, for all the page knows.
    expect(edited()).toEqual({ rowId: "1", columnId: "name" })
    // No button is down for this move.
    await userEvent.hover(screen.getByRole("grid"))
    await settle()
    expect(edited()).toBeNull()
    expect(save.mock.calls).toEqual([["Masonx"]])
  })
})

describe("select editor among others", () => {
  it.each(["table", "row", "modal"] as const)(
    "stays when it is closed or left (%s)",
    async (editDisplayMode) => {
      render(<Harness editDisplayMode={editDisplayMode} />)
      if (editDisplayMode !== "table") {
        act(() => table.beginRowEdit(table.getRow("1")))
      }
      await settle()
      const select = () => screen.getAllByRole("combobox")[0]!
      await userEvent.click(select())
      await expect.poll(list).not.toBeNull()
      await settle()
      await userEvent.click(option("Oslo"))
      await expect.poll(list).toBeNull()
      await settle()
      expect(document.activeElement).toBe(select())
      await userEvent.keyboard("{Shift>}{Tab}{/Shift}")
      await settle()
      expect(screen.getAllByRole("combobox").length).toBeGreaterThan(0)
      expect(table.getState().editingRowId).toBe(
        editDisplayMode === "table" ? null : "1"
      )
      expect(save).not.toHaveBeenCalled()
    }
  )
})
