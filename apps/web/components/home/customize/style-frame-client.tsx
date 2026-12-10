"use client"

import dynamic from "next/dynamic"
import * as React from "react"

import { setStyleClass } from "@/lib/apply-style"
import type { StyleName } from "@/lib/site-styles"
import { themeVars } from "@/lib/theme-presets"
import {
  isToFrame,
  type FrameTheme,
  type FromFrame,
} from "@/lib/style-frame-protocol"

const Table = dynamic(() => import("./frame-table"), {
  ssr: false,
  loading: () => <div className="h-[420px]" />,
})

/** Renders the table in one style and follows the theme the home page sends. */
export function StyleFrameClient({ style }: { style: StyleName }) {
  const [icons, setIcons] = React.useState<FrameTheme["icons"]>("lucide")
  const rootRef = React.useRef<HTMLDivElement>(null)

  // The page links the style's sheet; the class makes its rules apply.
  React.useLayoutEffect(() => {
    setStyleClass(style)
  }, [style])

  React.useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (
        event.source !== window.parent ||
        event.origin !== window.location.origin ||
        !isToFrame(event.data)
      )
        return
      const { theme } = event.data
      const root = document.documentElement
      root.classList.toggle("dark", theme.dark)
      for (const [k, v] of Object.entries(themeVars(theme, theme.dark)))
        root.style.setProperty(k, v)
      setIcons(theme.icons)
    }
    window.addEventListener("message", onMessage)
    return () => window.removeEventListener("message", onMessage)
  }, [])

  React.useEffect(() => {
    const node = rootRef.current
    if (!node || window.parent === window) return
    const observer = new ResizeObserver(() => {
      const message: FromFrame = {
        type: "srt:height",
        height: Math.ceil(node.scrollHeight),
      }
      window.parent.postMessage(message, window.location.origin)
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    <div
      ref={rootRef}
      data-pagefind-ignore
      className="bg-background p-3 font-sans text-foreground"
    >
      <Table icons={icons === "remix" ? "remix" : "lucide"} />
    </div>
  )
}
