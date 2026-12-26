import { h } from '../dom.js'
import { mustSignIn } from '../sync.js'

const SEEN = 'lifelog-seen'
const AWAY = 12 * 60 * 60 * 1000
const SHOWN = 2000

/** Notes that the diary is open now. */
export const seen = () => localStorage.setItem(SEEN, String(Date.now()))

/** Shows the icon for two seconds to someone who is logged in and was away for 12 hours or more. The diary opens behind it. */
export async function greet() {
  const last = Number(localStorage.getItem(SEEN))
  seen()
  if (!last || Date.now() - last < AWAY || document.querySelector('.greet') || (await mustSignIn())) return
  const cover = h('div', { class: 'greet' }, h('img', { src: '/icon.svg', alt: 'Lifelog', width: 128, height: 128 }))
  document.body.append(cover)
  setTimeout(() => cover.remove(), SHOWN)
}
