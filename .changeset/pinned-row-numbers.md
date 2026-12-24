---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** A pinned row from another page shows the number of its own place in the table. It showed `0`, or the last number of the page before. A pinned row that the filters leave out has no number. The numbers start at 1 when pagination is turned off, or infinite scroll turned on, while the table was on a later page.
