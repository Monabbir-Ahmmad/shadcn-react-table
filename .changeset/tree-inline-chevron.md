---
"@monabbir/shadcn-react-table": minor
---

**New:** A tree can put each row's chevron inside the first column (`positionExpandColumn: "inline"`), with the expand-all button before that column's title, and draw a guide line per level (`enableTreeGuides`). With the chevron inside the first column, the Right and Left arrow keys open and close a tree row from that column's cell.

**Fixed:** Auto-sizing the first column of a tree counts the indentation of each row, so deep names are no longer cut.

**Fixed:** Rows show or hide their chevron when `getRowCanExpand` changes, instead of keeping the one they had. Pass the same function on every render: a new one each time makes every row draw again.

**Fixed:** The room of the expand-all button follows the first column of the tree when the column order, the visibility or the grouping change, with the column resizing on or off. The column that is no longer first gives it back.
