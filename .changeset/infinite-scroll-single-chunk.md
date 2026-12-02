---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Infinite scroll asked for two chunks each time the bottom came near: the second one right after the first landed, although the new rows had pushed the bottom far out of reach. The table now checks where the bottom is after the new rows are laid out, so it asks again only when a chunk was too short to fill the view. `onLoadMore` no longer has to be a stable function.
