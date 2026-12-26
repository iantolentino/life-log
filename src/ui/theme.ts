import { cleanLook, shades, type Colors, type Look } from '../doodle/look.js'
import { getSettings, saveSettings } from '../db.js'
import { mustSignIn } from '../sync.js'

const night = matchMedia('(prefers-color-scheme: dark)')
const THEME = 'lifelog-theme'
export type Theme = 'light' | 'dark'
// The choice belongs to the account. This copy only avoids a flash of the other one while the diary opens.
const lastTheme = localStorage.getItem(THEME)
let current: Look = cleanLook({ theme: lastTheme })
/** Until the user picks, it is the phone's own. */
export const theme = (): Theme => current.theme ?? (night.matches ? 'dark' : 'light')
export const look = () => current

/** Puts one palette on part of a page, such as a card in the design picker. */
export function paint(el: HTMLElement, colors: Colors) {
  for (const [name, value] of Object.entries(shades(colors, theme() === 'dark', current.font).vars)) el.style.setProperty(name, value)
  return el
}

function apply() {
  const root = document.documentElement
  const { paper, size, block } = shades(current.colors, theme() === 'dark', current.font)
  root.style.colorScheme = theme()
  // Some browsers darken light pages by themselves. "only" tells them to leave this one alone.
  if (theme() === 'light') root.style.colorScheme = 'only light'
  if (current.theme) localStorage.setItem(THEME, current.theme)
  else localStorage.removeItem(THEME)
  paint(root, current.colors)
  root.style.fontSize = `${size * 100}%`
  root.classList.toggle('block', block)
  for (const meta of document.querySelectorAll('meta[name=theme-color]')) meta.setAttribute('content', paper)
}
night.addEventListener('change', apply)
apply()

export async function loadLook() {
  const saved = cleanLook((await getSettings()).look)
  // Nobody is logged in yet, so the log in page keeps the theme that was on this phone last.
  current = (await mustSignIn()) ? { ...saved, theme: current.theme } : saved
  apply()
}
export async function changeLook(change: Partial<Look>) {
  current = { ...current, ...change }
  apply()
  await saveSettings({ look: current })
}
