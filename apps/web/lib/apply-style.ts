import {
  DEFAULT_STYLE,
  STYLE_SHEET_ID,
  STYLE_SHEET_LOADED,
  styleClass,
  styleSheetHref,
  type StyleName,
} from "@/lib/site-styles"

const TRANSITIONS_OFF = "*,*::before,*::after{transition:none!important}"

/** The sheet being loaded for the latest pick, if any. Later picks win. */
let pending: HTMLLinkElement | null = null

/**
 * Puts `style-<name>` on <html>, replacing any other style class, with
 * transitions off for the swap so primitives don't animate between styles.
 */
export function setStyleClass(style: StyleName): void {
  const root = document.documentElement
  const others = Array.from(root.classList).filter(
    (name) => name.startsWith("style-") && name !== styleClass(style)
  )
  if (!others.length && root.classList.contains(styleClass(style))) return
  const off = document.createElement("style")
  off.textContent = TRANSITIONS_OFF
  document.head.appendChild(off)
  root.classList.remove(...others)
  root.classList.add(styleClass(style))
  // Force a style recalc while transitions are off, then turn them back on.
  void window.getComputedStyle(document.body).opacity
  setTimeout(() => off.remove(), 1)
}

function dropPending() {
  pending?.remove()
  pending = null
}

/**
 * Makes `link` the pending sheet for `style`: on load it becomes the current
 * sheet and the class swaps, unless a later pick took over. On error it goes,
 * and if `style` was already showing (the head script swaps first where
 * render blocking works) the default comes back.
 */
function watch(link: HTMLLinkElement, style: StyleName) {
  pending = link
  link.addEventListener("load", () => {
    if (pending !== link) return
    pending = null
    link.setAttribute(STYLE_SHEET_LOADED, "")
    const current = document.getElementById(STYLE_SHEET_ID)
    if (current !== link) current?.remove()
    link.id = STYLE_SHEET_ID
    setStyleClass(style)
  })
  link.addEventListener("error", () => {
    if (pending === link) pending = null
    link.remove()
    if (document.documentElement.classList.contains(styleClass(style))) {
      setStyleClass(DEFAULT_STYLE)
    }
    console.error(`style sheet failed to load: ${link.getAttribute("href")}`)
  })
}

/**
 * Switches the whole site to `style`. The default style is bundled, so it
 * only drops the linked sheet. Any other style links its sheet and swaps the
 * class once it has loaded, so the page is never unstyled; if the sheet
 * fails, the current style stays. A sheet the head script linked is reused,
 * and waited for if it is still loading.
 */
export function applyStyle(style: StyleName, basePath: string): void {
  const current = document.getElementById(STYLE_SHEET_ID)
  if (style === DEFAULT_STYLE) {
    dropPending()
    current?.remove()
    setStyleClass(style)
    return
  }
  if (current?.getAttribute("data-style") === style) {
    if (current.hasAttribute(STYLE_SHEET_LOADED)) {
      dropPending()
      setStyleClass(style)
    } else if (pending !== current) {
      dropPending()
      watch(current as HTMLLinkElement, style)
    }
    return
  }
  if (pending?.getAttribute("data-style") === style) return

  dropPending()
  const link = document.createElement("link")
  link.rel = "stylesheet"
  link.setAttribute("href", styleSheetHref(style, basePath))
  link.setAttribute("data-style", style)
  watch(link, style)
  document.head.appendChild(link)
}
