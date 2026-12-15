/**
 * Keeps a style sheet written for a page of its own inside one part of the
 * app. pdf.js's viewer CSS styles `:root` and common class names such as
 * `.sidebar`; loaded as it is, it turned the app's left sidebar into a white
 * card with rounded corners, a border and a shadow, whatever the color theme,
 * as soon as a PDF had been opened.
 *
 * The sheet's `:root` rules move to the scope's root, and its own color scheme
 * is dropped, so that its `light-dark()` colors follow the app's look rather
 * than the system's.
 */
export function scopeCss(css: string, root: string): string {
  const body = css
    .replace(/(:root\s*\{\s*)color-scheme:\s*light dark;\s*/g, '$1')
    .replace(/:root\b/g, ':scope')
  return `@scope (${root}) {\n${body}\n}\n`
}
