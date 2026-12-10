/** The id of the <style> element that holds the customizer's theme. */
export const THEME_STYLE_ID = "site-theme"

/**
 * Writes the customizer's theme CSS (see `themeCss`) into one <style> at the
 * end of <head>, after the site's own CSS, so it wins over globals.css.
 */
export function applyThemeCss(css: string): void {
  let sheet = document.getElementById(THEME_STYLE_ID)
  if (!sheet) {
    sheet = document.createElement("style")
    sheet.id = THEME_STYLE_ID
    document.head.appendChild(sheet)
  }
  sheet.textContent = css
}
