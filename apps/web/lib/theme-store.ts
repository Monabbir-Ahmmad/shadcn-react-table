import type { IconLibrary } from "@/components/examples/icon-sets"
import { DEFAULT_STYLE, isStyleName, type StyleName } from "@/lib/site-styles"

export interface ThemePrefs {
  accent: string
  base: string
  font: string
  heading: string
  radius: string
  menuAccent: string
  icons: IconLibrary
  /** The shadcn style the whole site renders in. */
  style: StyleName
}

export const KEY = "shadcn-react-table-theme"

export const DEFAULT_PREFS: ThemePrefs = {
  accent: "lime",
  base: "mist",
  font: "geist",
  heading: "geist",
  radius: "0rem",
  menuAccent: "subtle",
  icons: "lucide",
  style: DEFAULT_STYLE,
}

/** Radii saved by earlier versions, mapped to the current presets. */
const RADIUS_RENAMES: Record<string, string> = { "0.65rem": "0.625rem" }

/** Saved prefs over the defaults, with old values moved to current ones. */
export function migratePrefs(saved: Partial<ThemePrefs>): ThemePrefs {
  const prefs = { ...DEFAULT_PREFS, ...saved }
  return {
    ...prefs,
    radius: RADIUS_RENAMES[prefs.radius] ?? prefs.radius,
    style: isStyleName(prefs.style) ? prefs.style : DEFAULT_STYLE,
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
