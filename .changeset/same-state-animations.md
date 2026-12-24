---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** A table whose `expanded` or `rowPinning` state is a new object of the same value on every render no longer measures all of its rows each time, and rows that are gliding or fading out finish their animation.
