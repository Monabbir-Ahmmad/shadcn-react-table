---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** The `multi-select` filter finds options by their label and shows the labels of the picked ones. A value picked in a `select` or `multi-select` filter stays in the list, with a count of 0, when another filter leaves no row with it, so it can be seen and unpicked. Both match cells that hold a list: with `getUniqueValues` on a tags column the options were the single tags, but picking one found no rows. The options taken from the column's values are in number order (2 before 10), a number and the same number as text count as one option, and blank cells no longer add an empty one.
