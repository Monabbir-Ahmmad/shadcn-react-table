---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** `<DataTable>` and the parts in your own layout follow new data and options also when their table comes from `useDataTableInstance()`, in a component that is not drawn again with the one that calls `useDataTable`: a memoized one, one passed as `children`, or any such component without props in an app built with React Compiler. A `DataTablePagination` in a footer like that kept showing "0–0 of 0" after the rows had loaded.
