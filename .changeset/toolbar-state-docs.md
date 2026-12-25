---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** The docs said that the toolbar's render options always see the current state. They are drawn again when the state changes, but not when only the cell or row being edited or the row draft changes (`editingCell`, `editingRowId`, `rowDraft`): show those inside `table.Subscribe`. The toolbar guide now also says how a component that you give `table` to in one of these options can show the state in an app built with React Compiler, where what it reads from `table` in its own render keeps its first value: read it inside `table.Subscribe`, or in the option and pass it on as a prop.
