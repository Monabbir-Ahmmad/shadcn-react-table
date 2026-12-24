---
"@monabbir/shadcn-react-table": patch
---

**Changed:** The Equals and Not equals modes of a `range` or `range-slider` column compare numbers, so typing `10.0`, `1.50` or `1e3` finds 10, 1.5 and 1000. The two boxes of a number range are named after their column for screen readers ("Filter by Price (Min)"), where every range said "Min" and "Max". Tests that look the boxes up by `Min` or `Max` need the new name.
