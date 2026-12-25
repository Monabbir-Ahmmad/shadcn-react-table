---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** A column group no longer widens the narrow columns under it. Without column resizing or a grid `layoutMode`, the header and footer of a group were at least as wide as the group column's own size (150px by default) whatever was under them, so a group over a single column with `size: 80` drew that column 150px wide, also with column virtualization. They now take their width from the columns under them. A `size` or `minSize` set on a group column no longer widens the columns under it: size those columns instead.
