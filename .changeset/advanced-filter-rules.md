---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Advanced filter rules. An unfinished rule no longer switches off the others when matching any rule, and the toolbar badge does not count it. Rules on `date`, `datetime` and `time` columns compare by day, to the minute and by time of day, as the column filters do (a cell with a time never equalled its day, and the last day of a range was cut off at midnight). A rule added next to rules restored from storage no longer shares an id with one of them, so editing or removing one leaves the other alone.
