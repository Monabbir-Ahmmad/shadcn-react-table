---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** The `multi-select` filter finds options by their label and shows the labels of the picked ones. A value picked in a `select` or `multi-select` filter stays in the list, with a count of 0, when another filter leaves no row with it, so it can be seen and unpicked.
