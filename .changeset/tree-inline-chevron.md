---
"@monabbir/shadcn-react-table": minor
---

**New:** A tree can put each row's chevron inside the first column (`positionExpandColumn: "inline"`), with the expand-all button before that column's title, and draw a guide line per level (`enableTreeGuides`). The Right and Left arrow keys open and close a tree row from its first cell.

**Fixed:** Auto-sizing the first column of a tree counts the indentation of each row, so deep names are no longer cut.
