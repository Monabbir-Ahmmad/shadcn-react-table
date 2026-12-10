import {
  DEFAULT_STYLE,
  STYLE_SHEET_ID,
  STYLE_SHEET_LOADED,
  STYLES,
} from "@/lib/site-styles"
import { KEY } from "@/lib/theme-store"

const json = JSON.stringify

/**
 * The inline <head> script that applies the saved shadcn style before first
 * paint. It links the style's sheet and swaps the `style-*` class on <html>:
 * at once where the browser supports `blocking="render"` (the page waits for
 * the sheet), else on the sheet's load, so the page shows the default style meanwhile and
 * is never unstyled. The link is marked once loaded, for `applyStyle`. If the
 * sheet fails, the link goes and the default comes back. A missing, default or
 * unknown style does nothing, and the script never throws.
 */
export function buildStyleScript(basePath: string): string {
  const names = STYLES.map((s) => s.name)
  return (
    `(function(){try{` +
    `var s=JSON.parse(localStorage.getItem(${json(KEY)})||"null"),n=s&&typeof s==="object"?s.style:null;` +
    `if(${json(names)}.indexOf(n)<0||n===${json(DEFAULT_STYLE)})return;` +
    `var d=document.documentElement,swap=function(m){var l=d.classList;for(var i=l.length-1;i>=0;i--)if(l[i].indexOf("style-")===0)l.remove(l[i]);l.add("style-"+m)};` +
    `var k=document.createElement("link");k.rel="stylesheet";k.id=${json(STYLE_SHEET_ID)};` +
    `k.setAttribute("href",${json(basePath)}+"/styles/style-"+n+".css");k.setAttribute("data-style",n);` +
    `var b=!!(k.blocking&&k.blocking.supports&&k.blocking.supports("render"));` +
    `k.addEventListener("load",function(){k.setAttribute(${json(STYLE_SHEET_LOADED)},"");if(!b&&k.isConnected)swap(n)});` +
    `k.addEventListener("error",function(){k.remove();if(d.classList.contains("style-"+n))swap(${json(DEFAULT_STYLE)})});` +
    `if(b){k.setAttribute("blocking","render");swap(n)}` +
    `document.head.appendChild(k)` +
    `}catch(e){}})()`
  )
}
