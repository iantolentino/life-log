import { cleanLook, FIRST_LOOK, shades, type Colors, type Look } from '../doodle/look.js'
import { getSettings, saveSettings } from '../db.js'

const night = matchMedia('(prefers-color-scheme: dark)')
const THEME = 'lifelog-theme'
export type Theme = 'light' | 'dark'
/** Kept per phone, outside the diary, so the sign-in page has it too. Until the user picks, it is the phone's own. */
export function theme(): Theme {
  const saved = localStorage.getItem(THEME)
  return saved === 'light' || saved === 'dark' ? saved : night.matches ? 'dark' : 'light'
}
export function changeTheme(to: Theme) {
  localStorage.setItem(THEME, to)
  apply()
}
let current: Look = FIRST_LOOK
export const look = () => current

/** Puts one palette on part of a page, such as a card in the design picker. */
export function paint(el: HTMLElement, colors: Colors) {
  for (const [name, value] of Object.entries(shades(colors, theme() === 'dark').vars)) el.style.setProperty(name, value)
  return el
}

function apply() {
  const root = document.documentElement
  const { paper, size, block } = shades(current.colors, theme() === 'dark')
  root.style.colorScheme = theme()
  paint(root, current.colors)
  root.style.fontSize = `${size * 100}%`
  root.classList.toggle('block', block)
  for (const meta of document.querySelectorAll('meta[name=theme-color]')) meta.setAttribute('content', paper)
}
night.addEventListener('change', apply)
apply()

export async function loadLook() {
  current = cleanLook((await getSettings()).look)
  apply()
}
export async function changeLook(change: Partial<Look>) {
  current = { ...current, ...change }
  apply()
  await saveSettings({ look: current })
}
