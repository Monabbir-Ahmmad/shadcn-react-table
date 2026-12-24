---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** With infinite scroll, a load that failed was asked for again at once, and again without end. After a load that left `data` as it was (the same array), `onLoadMore` now waits until the user scrolls away from the bottom and back, or until `data` or `hasNextPage` change. After an empty chunk that came with a new `data` array, the table asks for the next one as before, but at most 10 times in a row without new rows, so memoize a `data` array that you build from pages.
