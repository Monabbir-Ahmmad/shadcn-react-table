# Best practices

A few habits keep tables fast, typed and easy to change.

## Keep `data` and `columns` stable

The table rebuilds its rows when `data` or `columns` change identity. Define columns at module scope (or in `useMemo`), and keep data in state, a memo or your query cache:

```tsx
// Module scope: created once.
const columns: DataTableColumnDef<Person>[] = [
  { accessorKey: "name", header: "Name" },
]

function People() {
  const { data = [] } = usePeopleQuery() // stable, from the cache
  const table = useDataTable({ data, columns, getRowId: (row) => row.id })
  return <DataTable table={table} />
}
```

Avoid building them inline — this rebuilds the table on every render:

```tsx
useDataTable({
  data: people.filter(isActive),
  columns: [{ accessorKey: "name", header: "Name" }],
})
```

The same goes for `displayColumnDefOptions` and the custom function maps (`filterFns`, `sortFns`, `aggregationFns`).

## Always pass `getRowId`

Selection, editing, pinning, drag and drop and the row-state optimizations all key rows by id. Without `getRowId` rows are keyed by index, so selecting row 3 and then sorting selects someone else.

## Type columns with `DataTableColumnDef`

```tsx
import type { DataTableColumnDef } from "@/components/ui/data-table"

const columns: DataTableColumnDef<Person>[] = [
  { accessorKey: "age", header: "Age", meta: { filterVariant: "range" } },
]
```

`accessorKey` is checked against your row type, `meta` knows every column option of the table, and render callbacks get the full table (`table.getState()`, `table.dataTable`, the methods).

## Read state where you render it

The component that calls `useDataTable` doesn't re-render when the table's state changes — that's what keeps big tables fast. When it shows state, subscribe to just that part:

```tsx
<table.Subscribe selector={(state) => state.rowSelection}>
  {(selection) => <span>{Object.keys(selection).length} selected</span>}
</table.Subscribe>
```

Event handlers and effects can call `table.getState()` directly. Inside `<DataTable>`, so can the toolbar's render options (`renderTopToolbarCustomActions`, `renderToolbarInternalActions`, `renderBottomToolbarCustomActions`), except for the cell or row being edited and the row draft (`editingCell`, `editingRowId`, `rowDraft`): they are not drawn again when only those change, so show them inside `table.Subscribe`. What you draw inside a row does not follow all state: see [Functions that read the table state](/docs/guides/slot-props#functions-that-read-the-table-state).

## Don't rely on `table` keeping its identity

`useDataTable` returns a new `table` object on every render, over the same table underneath. That's how `<DataTable>` gets new data and options when your app builds with React Compiler, which skips an element whose props keep their identity.

- An effect or memo that lists `table` as a dependency runs again on every render. Depend on the values it reads instead.
- Don't spread `table` (`{ ...table }`): its fields and methods are read through the prototype.
- Tables the block hands back, like a row drop's `over.table`, are the `table` your latest render got, so `over.table === doneTable` works.

## Control only what you need

Pass `initialState` for starting values, and `state` + `on…Change` only for the slices your app owns (the URL, a server query). Everything else can stay inside the table.

## Style through `slotProps`

Add classes and attributes with [`slotProps`](/docs/guides/slot-props) instead of editing the installed files, so updating the block stays a re-install.

## Related

- [State management](https://monabbir-ahmmad.github.io/shadcn-react-table/docs/guides/state): The data table keeps all of its state in TanStack Table's store: the standard table state (sorting, filters, selection…) and its own UI state (density, editing, filter modes…).
- [Production-ready tables](https://monabbir-ahmmad.github.io/shadcn-react-table/docs/guides/production-ready): A table over a real API: data fetched with React Query, paging, sorting and search done on the server, the table's state kept in one hook, and edits saved through a mutation.
- [Updating](https://monabbir-ahmmad.github.io/shadcn-react-table/docs/guides/updating): shadcn add copies this block's source into your project — after that, the code is yours, and upstream releases don't reach it automatically.
