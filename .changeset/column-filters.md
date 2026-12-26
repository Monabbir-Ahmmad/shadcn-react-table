---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Column filters:

- The `equals` and `notEquals` modes of date filters compare whole days. Before, `equals`, the default of a date column, only matched cells at exactly midnight. Empty and Not empty on a `date-range` column, or a date filter restored from JSON, no longer crash the table.
- Typing no longer loses keystrokes when the filter state is stored late, as in a router.
- Changing a filter mode from outside filters the rows again, clearing a filter in the Empty mode brings its field back, and picking the mode that is already ticked keeps the value.
- `select` and `multi-select` filters keep a picked value in the list when no row has it, match cells that hold a list, and sort numbers as numbers. A `multi-select` finds options by their label.
- A column with a nested key (`address.zip`) or an `accessorFn` uses its `meta.filterVariant` and `meta.filterMode`, and `defaultColumn.meta` counts too.
- The advanced filter tests child rows, ignores unfinished rules, and compares dates and times as the column filters do. Rules added next to restored ones no longer share an id.
- The filter button and the filter row show when every column is in a header group.
- `enableFilters` can be turned off and on again.
