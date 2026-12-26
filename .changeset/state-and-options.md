---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** State and options:

- An `undefined` value in `state` or `initialState`, or an `undefined` handler, means "not given". It crashed the table, froze that part of it or switched sorting off.
- Two updates of the same controlled state in one event no longer lose the first one.
- An `undefined` icon or label in `DataTableConfigProvider` keeps the default.
- Functions in the `meta` of `displayColumnDefOptions` and `defaultDisplayColumn` see the latest state.
- `defaultColumn.cell`, and the custom cell of a column with a nested key, are kept while a search is highlighted.
