import { transformAsync } from "@babel/core"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import reactCompiler from "babel-plugin-react-compiler"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import type { ComponentType } from "react"
import { afterEach, describe, expect, it } from "vitest"

import { FullscreenTable } from "../../../../test/react-compiler/fullscreen-table"
import {
  SavingFromComponent,
  SavingFromMeta,
  SavingFromTable,
  SavingFromTableInComponent,
} from "../../../../test/react-compiler/saving-table"
import { StateReadersTable } from "../../../../test/react-compiler/state-readers-table"
import {
  UserTable,
  type User,
} from "../../../../test/react-compiler/user-table"
import { DataTable } from "./data-table"
import type { DataTableColumnDef } from "./table-types"
import type { DataTableInstance } from "./types"
import { useDataTable } from "./use-data-table"

// Vitest globals are off, so Testing Library does not auto-unmount.
afterEach(cleanup)

// The tables of test/react-compiler/saving-table and state-readers-table once
// more. This file is not compiled, so they run as in an app without the
// compiler: every render makes their inline functions anew.
const columns: DataTableColumnDef<User>[] = [
  { accessorKey: "name", header: "Name" },
]
const users: User[] = [{ id: "1", name: "Mason" }]

type Saving = { isSaving: boolean }

function PlainSavingFromComponent({ isSaving }: Saving) {
  const table = useDataTable<User>({
    data: users,
    columns,
    getRowId: (row) => row.id,
    isSaving,
    renderRowActions: () => <button disabled={isSaving}>Archive</button>,
  })
  return <DataTable table={table} />
}

function PlainSavingFromTable({ isSaving }: Saving) {
  const table = useDataTable<User>({
    data: users,
    columns,
    getRowId: (row) => row.id,
    isSaving,
    renderRowActions: ({ table }) => (
      <button disabled={table.dataTable.isSaving}>Archive</button>
    ),
  })
  return <DataTable table={table} />
}

function ArchiveButton({ table }: { table: DataTableInstance<User> }) {
  return <button disabled={table.dataTable.isSaving}>Archive</button>
}

function PlainSavingFromTableInComponent({ isSaving }: Saving) {
  const table = useDataTable<User>({
    data: users,
    columns,
    getRowId: (row) => row.id,
    isSaving,
    renderRowActions: ({ table }) => <ArchiveButton table={table} />,
  })
  return <DataTable table={table} />
}

function PlainSavingFromMeta({ isSaving }: Saving) {
  const table = useDataTable<User>({
    data: users,
    columns,
    getRowId: (row) => row.id,
    isSaving,
    meta: { isSaving },
    renderRowActions: ({ table }) => (
      <button disabled={(table.options.meta as Saving).isSaving}>
        Archive
      </button>
    ),
  })
  return <DataTable table={table} />
}

function PlainStateReadersTable() {
  const table = useDataTable<User>({
    data: users,
    columns,
    getRowId: (row) => row.id,
    renderTopToolbarCustomActions: ({ table }) => (
      <span>top {table.getState().isFullscreen ? "large" : "small"}</span>
    ),
    renderBottomToolbarCustomActions: ({ table }) => (
      <span>bottom {table.getState().isFullscreen ? "large" : "small"}</span>
    ),
    renderRowActions: ({ table }) => (
      <span>row {table.getState().isFullscreen ? "large" : "small"}</span>
    ),
  })
  return <DataTable table={table} />
}

/** Whether a component went through the compiler, which caches in `$[n]`. */
const isCompiled = (component: ComponentType<never>) =>
  /\$\[\d+\]/.test(component.toString())

/** Whether a compiled component still makes a function itself. One that uses
 *  no value of the component is moved out of it by the compiler, and is then
 *  the same function on every render. */
const makesFunction = (component: ComponentType<never>) =>
  component.toString().includes("=>")

describe("DataTable — under React Compiler", () => {
  it("runs the compiled component", () => {
    // Guards the setup: the fixture must go through the compiler, which
    // caches the `<DataTable>` element on `table`, or the tests below prove
    // nothing.
    expect(UserTable.toString()).toMatch(/\$\[\d+\] !== table/)
  })

  it("shows new data passed to a compiled component", () => {
    const { rerender } = render(
      <UserTable users={[{ id: "1", name: "Mason" }]} />
    )
    expect(screen.getByText("Mason")).toBeTruthy()

    rerender(<UserTable users={[{ id: "1", name: "Lily" }]} />)
    expect(screen.queryByText("Mason")).toBeNull()
    expect(screen.getByText("Lily")).toBeTruthy()
  })

  it("redraws rows whose functions use the component's own state", () => {
    expect(FullscreenTable.toString()).toMatch(/\$\[\d+\] !== isFullscreen/)
    render(<FullscreenTable />)
    const row = () => screen.getByText("Mason").closest("tr")!
    expect(row().className).not.toContain("text-base")
    fireEvent.click(screen.getByRole("button", { name: "Enter full screen" }))
    expect(row().className).toContain("text-base")
    expect(screen.queryByText("large")).not.toBeNull()
  })

  // Rows are not drawn again for `isSaving` itself. They show a save that
  // starts when something else redraws them: a new function, or a new value
  // in `meta`.
  describe("row actions that show the isSaving option", () => {
    const archive = () =>
      screen.getByRole<HTMLButtonElement>("button", { name: "Archive" })
    /** Whether the row shows a save that starts after it was drawn. */
    const followsSaving = (Table: ComponentType<Saving>) => {
      const { rerender } = render(<Table isSaving={false} />)
      expect(archive().disabled).toBe(false)
      rerender(<Table isSaving />)
      return archive().disabled
    }

    it("follow it when the inline function uses the component's own value", () => {
      expect(isCompiled(SavingFromComponent)).toBe(true)
      // Made again for a new value.
      expect(makesFunction(SavingFromComponent)).toBe(true)
      expect(followsSaving(SavingFromComponent)).toBe(true)
    })

    it.each([
      ["the inline function", SavingFromTable],
      ["a component that it renders", SavingFromTableInComponent],
    ])("keep the old value when %s reads it from the table", (_, Table) => {
      expect(isCompiled(Table)).toBe(true)
      expect(makesFunction(Table)).toBe(false)
      expect(followsSaving(Table)).toBe(false)
    })

    it("follow it when the inline function reads it from meta", () => {
      expect(isCompiled(SavingFromMeta)).toBe(true)
      // The function is kept: the new value in `meta` redraws the rows.
      expect(makesFunction(SavingFromMeta)).toBe(false)
      expect(followsSaving(SavingFromMeta)).toBe(true)
    })

    it.each([
      ["the component's own value", PlainSavingFromComponent],
      ["the table", PlainSavingFromTable],
      ["the table, in a component", PlainSavingFromTableInComponent],
      ["meta", PlainSavingFromMeta],
    ])("follow it without the compiler, read from %s", (_, Table) => {
      expect(isCompiled(Table)).toBe(false)
      expect(followsSaving(Table)).toBe(true)
    })
  })

  // The toolbars are drawn again for full screen, so their functions can read
  // it from the table, and a function that the compiler keeps shows the new
  // value too. A row is not drawn again for it.
  it.each([
    ["compiled", StateReadersTable, true],
    ["not compiled", PlainStateReadersTable, false],
  ])(
    "shows full screen read from the table in the toolbars, but not in a row: %s",
    (_, Table, compiled) => {
      expect(isCompiled(Table)).toBe(compiled)
      if (compiled) expect(makesFunction(Table)).toBe(false)
      render(<Table />)
      const shown = () =>
        ["top", "bottom", "row"].map(
          (part) => screen.getByText(new RegExp(`^${part} `)).textContent
        )
      expect(shown()).toEqual(["top small", "bottom small", "row small"])
      fireEvent.click(screen.getByRole("button", { name: "Enter full screen" }))
      expect(shown()).toEqual(["top large", "bottom large", "row small"])
    }
  )

  // The table's source is copied into the app, so the app's compiler sees it
  // too. The parts read one long-lived `table`, which the compiler would take
  // for unchanged and show old rows, so each file that it would compile opts
  // out with "use no memo".
  it("leaves the table's own files alone", async () => {
    const root = join(__dirname, "..")
    const files = readdirSync(root, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file) && !file.includes(".test."))
      .map((file) => join(root, file))
    expect(files.length).toBeGreaterThan(100)
    const compiled = await Promise.all(
      files.map(async (filename) => {
        const result = await transformAsync(readFileSync(filename, "utf8"), {
          filename,
          babelrc: false,
          configFile: false,
          parserOpts: { plugins: ["jsx", "typescript"] },
          plugins: [reactCompiler],
        })
        return result?.code?.includes("react/compiler-runtime")
      })
    )
    expect(files.filter((_, i) => compiled[i])).toEqual([])
  }, 60_000)
})
