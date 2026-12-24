---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** With infinite scroll, a load that failed was asked for again at once, and again without end. After a load that added no rows, `onLoadMore` now waits until the user scrolls away from the bottom and back, or until the rows or `hasNextPage` change.
