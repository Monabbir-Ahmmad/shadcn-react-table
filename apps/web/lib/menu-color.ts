import { isInverted, type MenuColor } from "@/lib/theme-presets"

// A closing menu is skipped: the translucent class turns animations off,
// which would cancel its exit animation and leave Radix holding it open.
// It unmounts anyway, and the next one opens with the new look.
const MENUS =
  ":is(.cn-menu-target, [data-menu-translucent]):not([data-state=closed])"

function update(color: MenuColor) {
  const menus = document.querySelectorAll<HTMLElement>(MENUS)
  if (!menus.length) return
  const inverted = isInverted(color)
  const translucent =
    color === "default-translucent" || color === "inverted-translucent"

  // Transitions off for the swap, so menus don't animate between looks.
  menus.forEach((menu) => {
    menu.style.transition = "none"
  })
  menus.forEach((menu) => {
    if (menu.classList.contains("cn-menu-target")) {
      menu.classList.toggle("dark", inverted)
    }
    // A solid menu keeps a data attribute instead of the class, so it can
    // still be found when translucency comes back.
    if (translucent) {
      menu.classList.add("cn-menu-translucent")
      menu.removeAttribute("data-menu-translucent")
    } else if (menu.classList.contains("cn-menu-translucent")) {
      menu.classList.remove("cn-menu-translucent")
      menu.setAttribute("data-menu-translucent", "")
    }
  })
  void document.body.offsetHeight
  menus.forEach((menu) => {
    menu.style.transition = ""
  })
}

/**
 * Applies a shadcn menu color to every menu (`.cn-menu-target`): inverted
 * menus get the `dark` class, and translucency comes and goes with the
 * `cn-menu-translucent` class. Menus open in portals later, so it watches
 * the page and styles them as they appear, once per frame. Returns the
 * cleanup. A port of shadcn's create page (design-system-provider.tsx).
 */
export function applyMenuColor(color: MenuColor): () => void {
  let frame = 0
  update(color)
  const observer = new MutationObserver(() => {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      update(color)
    })
  })
  observer.observe(document.body, { childList: true, subtree: true })
  return () => {
    observer.disconnect()
    if (frame) cancelAnimationFrame(frame)
  }
}
