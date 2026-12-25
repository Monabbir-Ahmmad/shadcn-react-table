---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** A value keeps its width when a search or a column filter marks a match in it, so it still fits a column that was fitted to its values. The mark is as wide as the matched text now, without the 2px it added on each side.
