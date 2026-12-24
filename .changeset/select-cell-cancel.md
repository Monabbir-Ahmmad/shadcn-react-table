---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** A `"select"` cell editor in cell mode can be left without saving: with Escape (the first closes an open list), by picking the current value again, or by closing the list, clicking or tabbing away. It stayed open until another value was saved. Clicking another cell or a button while a text or select editor is open now also opens that cell or works the button: the row got lower during the click, which then missed it. Going straight from one cell to another calls `onEditingCellChange` once, with the new cell, without a `null` in between. A pick with the keyboard keeps the focus in the cell.
