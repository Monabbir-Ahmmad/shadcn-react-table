# Advanced filter

Set `enableAdvancedFilter: true` to add a toolbar button that opens a dialog where users build compound filter rules — multiple conditions joined by **All** (AND) or **Any** (OR) logic. The button badges the number of active rules.

Example (`advanced-filter`):

```tsx
function AdvancedFilterExample() {
  const data = React.useMemo(() => baseUsers, [])
  const columns = useUserColumns()
  const table = useDataTable({
    data,
    columns,
    getRowId: (row) => row.id,
    enableAdvancedFilter: true,
    initialState: { pagination: { pageSize: 10 } },
  })
  return <DataTable table={table} />
}
```

```tsx
const table = useDataTable({
  data,
  columns,
  getRowId: (row) => row.id,
  enableAdvancedFilter: true,
})

return <DataTable table={table} />
```

## How it works

Each rule is a `{ columnId, operator, value }`. The available operators adapt to the column's `meta.filterVariant`:

| Variant                   | Operators                                                                                      |
| ------------------------- | ---------------------------------------------------------------------------------------------- |
| `text` (default)          | contains, does not contain, starts with, ends with, equals, not equals, is empty, is not empty |
| `select` / `multi-select` | equals, not equals, is empty, is not empty                                                     |
| `range` / `range-slider`  | equals, not equals, `>`, `≥`, `<`, `≤`, between, is empty, is not empty                        |
| `date` / `date-range`     | equals, not equals, `>`, `<`, between, is empty, is not empty                                  |
| `checkbox`                | equals                                                                                         |

The date-time and time variants have the operators of the date variants. Like the column filters, dates compare by day, date-times to the minute and times by time of day.

Build your rules in the dialog, then click **Apply** to filter the table. Closing or cancelling the dialog discards unapplied edits. A rule whose value is still missing filters nothing, and the badge leaves it out.

In [tree data](/docs/guides/tree), rules test the child rows too and follow TanStack's `filterFromLeafRows` and `maxLeafRowFilterDepth`, as the column filters do.

> **Additive to column filters:** The advanced filter is independent of the per-column filter row and global
>   search: a row must pass <em>all</em> active filter systems to be shown. Clear
>   the panel's rules (or use "Clear all") to remove just the advanced filters.

## Controlled usage

Drive the filter from your own state with `state.advancedFilter` + `onAdvancedFilterChange` (or seed an uncontrolled table with `initialState.advancedFilter`).

```tsx
const [filter, setFilter] = React.useState<AdvancedFilterGroup>({
  logic: "and",
  rules: [],
})

const table = useDataTable({
  data,
  columns,
  enableAdvancedFilter: true,
  state: { advancedFilter: filter },
  onAdvancedFilterChange: setFilter,
})
```

## Related

- [Column filtering](https://monabbir-ahmmad.github.io/shadcn-react-table/docs/guides/column-filtering): Each column can expose its own filter control in a per-column filter row.
- [Filter modes](https://monabbir-ahmmad.github.io/shadcn-react-table/docs/guides/filter-modes): Filter modes let users change how a column's filter is applied — for example matching with Contains, Starts with, Equals, Between, Greater than, or Empty.
- [useDataTable options](https://monabbir-ahmmad.github.io/shadcn-react-table/docs/api/use-data-table): useDataTable(options) accepts everything TanStack's TableOptions accepts (controlled state, on*Change, manual* flags, getRowId, getSubRows, initialState, …; column pinning in state/initialState keeps the left/right shape) plus the data-table options below.
