---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Two or more columns pinned to the same side no longer overlap when their content is wider than their `size`. Without column resizing or a grid `layoutMode`, each pinned column now sticks right next to the one before it, at the widths the columns are drawn at. The header of a second pinned column group no longer covers the first one either, in every layout, and in a group with only some of its columns pinned, the header and footer above and below the others scroll away with them. Such a group now has a header and a footer cell on each side of the pinned columns' edge, each with the group's title, menu and footer; without column resizing or a grid `layoutMode`, a pinned column narrower than that title grows to fit it.
