---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** The advanced filter tests the child rows of tree data like the column filters do, and follows `filterFromLeafRows` and `maxLeafRowFilterDepth`. It only tested the top-level rows and kept all of their children.
