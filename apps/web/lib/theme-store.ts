import type { IconLibrary } from "@/components/examples/icon-sets"
import { DEFAULT_STYLE, isStyleName, type StyleName } from "@/lib/site-styles"
import {
  fitMenuAccent,
  fitRadius,
  isMenuColor,
  isRadiusName,
  type MenuColor,
  type RadiusName,
} from "@/lib/theme-presets"

export interface ThemePrefs {
  accent: string
  base: string
  font: string
  heading: string
  radius: RadiusName
  menuAccent: string
  menuColor: MenuColor
  icons: IconLibrary
  /** The shadcn style the whole site renders in. */
  style: StyleName
}

export const KEY = "shadcn-react-table-theme"

export const DEFAULT_PREFS: ThemePrefs = {
  accent: "lime",
  base: "mist",
  font: "raleway",
  heading: "raleway",
  radius: "default",
  menuAccent: "subtle",
  menuColor: "default",
  icons: "lucide",
  style: DEFAULT_STYLE,
}

/**
 * Radii saved by earlier versions (CSS values) mapped to shadcn's presets.
 * 0rem was the old starting value, so it becomes the new one.
 */
const RADIUS_RENAMES: Record<string, RadiusName> = {
  "0rem": "default",
  "0.3rem": "small",
  "0.45rem": "small",
  "0.625rem": "medium",
  "0.65rem": "medium",
  "1rem": "large",
}

/** Saved prefs over the defaults, with old values moved to current ones. */
export function migratePrefs(saved: Partial<ThemePrefs>): ThemePrefs {
  const prefs = { ...DEFAULT_PREFS, ...saved }
  const style = isStyleName(prefs.style) ? prefs.style : DEFAULT_STYLE
  const radius = RADIUS_RENAMES[prefs.radius] ?? prefs.radius
  const menuColor = isMenuColor(prefs.menuColor) ? prefs.menuColor : "default"
  return {
    ...prefs,
    radius: fitRadius(style, isRadiusName(radius) ? radius : "default"),
    menuColor,
    menuAccent: fitMenuAccent(menuColor, prefs.menuAccent),
    style,
  }
}

export function readPrefs(): ThemePrefs {
  if (typeof window === "undefined") return DEFAULT_PREFS
  try {
    return migratePrefs(JSON.parse(localStorage.getItem(KEY) || "{}"))
  } catch {
    return DEFAULT_PREFS
  }
}

export function writePrefs(prefs: ThemePrefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs))
  } catch {
    /* ignore */
  }
}
