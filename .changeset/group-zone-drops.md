---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** With `positionToolbarDropZone: "both"`, each of the two "drop to group by" zones takes a dropped column, and only the one under the pointer is highlighted. The top one ignored the drop. A column that cannot be grouped (`enableGrouping: false`) is no longer grouped by a drop on the zone, and the zone does not react to it.
