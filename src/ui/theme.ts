import { cleanLook, FIRST_LOOK, shades, type Colors, type Look } from '../doodle/look.js'
import { getSettings, saveSettings } from '../db.js'

const night = matchMedia('(prefers-color-scheme: dark)')
let current: Look = FIRST_LOOK
export const look = () => current

/** Puts one palette on part of a page, such as a card in the design picker. */
export function paint(el: HTMLElement, colors: Colors) {
  for (const [name, value] of Object.entries(shades(colors, night.matches).vars)) el.style.setProperty(name, value)
  return el
}

function apply() {
  const root = document.documentElement
  const { paper, size, block } = shades(current.colors, night.matches)
  paint(root, current.colors)
  root.style.fontSize = `${size * 100}%`
  root.classList.toggle('block', block)
  for (const meta of document.querySelectorAll('meta[name=theme-color]')) meta.setAttribute('content', paper)
}
night.addEventListener('change', apply)

export async function loadLook() {
  current = cleanLook((await getSettings()).look)
  apply()
}
export async function changeLook(change: Partial<Look>) {
  current = { ...current, ...change }
  apply()
  await saveSettings({ look: current })
}
