// Browser tests measure real layout, so they need the real stylesheet.
import "./test/browser/styles.css"

// The primitives carry shadcn's `cn-*` hook classes; the default style's
// rules apply under `.style-maia`, as on the docs site.
document.documentElement.classList.add("style-maia")
