---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Choosing Empty or Not empty on a `date-range` column no longer crashes the table, and its single-date modes (Equals, Before, After…) pick one date. A date filter restored from JSON (local storage, a URL) no longer crashes the header either.
