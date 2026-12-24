---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** The selection banner now counts selected rows right. With server pagination the total is `rowCount`, and the banner and its **Clear selection** button stay when you go to a page without selected rows. It counts the rows in `rowSelection`, so selected children of a tree count, while group headings and a parent that only shows as checked because all its children are do not. A filter that hides selected rows no longer gives counts such as "10 of 1". **Clear selection** clears everything, also rows selected through `initialState`, and with `positionToolbarAlertBanner: "head-overlay"` the banner also shows for a selection the table starts with.
