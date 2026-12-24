---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Functions inside the `meta` of `displayColumnDefOptions` and `defaultDisplayColumn` (such as `slotProps.bodyCell`) see the latest state. They kept the values of the first render.
