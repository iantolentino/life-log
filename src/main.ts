import '@fontsource/kalam/latin-400.css'
import '@fontsource/kalam/latin-700.css'
import '@fontsource/patrick-hand/latin-400.css'
import '@fontsource/gaegu/latin-400.css'
import '@fontsource/gaegu/latin-700.css'
import '@fontsource/caveat/latin-400.css'
import '@fontsource/caveat/latin-700.css'
import '@fontsource/figtree/latin-400.css'
import '@fontsource/figtree/latin-700.css'
import '@fontsource/shantell-sans/latin-400.css'
import '@fontsource/shantell-sans/latin-700.css'
import './style.css'
import { processWaiting } from './ai/process.js'
import { dayKey } from './dates.js'
import { clearDrafts, onChange } from './db.js'
import { h } from './dom.js'
import { saveRecording } from './entries.js'
import { unfinishedRecording } from './recorder.js'
import { isPlaying, onQuiet, stopPlaying } from './ui/entry.js'
import { icon, still, toast } from './ui/kit.js'
import { sayRefreshed } from './ui/refresh.js'
import { greet, seen } from './ui/greet.js'
import { mustSignIn, onSync, startSync } from './sync.js'
import { signInView } from './ui/account.js'
import { recordSheet } from './ui/record.js'
import { settingsView } from './ui/settings.js'
import { loadLook } from './ui/theme.js'
import { brokenView, dayView, findView, lostView, monthView, todayView, type View } from './ui/views.js'

const title = h('h1', { tabindex: -1 })
const back = h('a', { class: 'back-link', href: '#/' })
const tools = h('div', { class: 'tools' })
const before = h('span', { class: 'beside' })
const after = h('span', { class: 'beside' })
const main = h('main', {})
const tab = (name: 'today' | 'month' | 'find' | 'settings', label: string, href: string) => ({ name, el: h('a', { href }, icon(name), h('span', {}, label)) })
const tabs = [tab('today', 'Today', '#/'), tab('month', 'Calendar', '#/month'), tab('find', 'Find', '#/find'), tab('settings', 'Settings', '#/settings')]
const talk = h('button', { class: 'talk', type: 'button', 'aria-label': 'Talk about today', onClick: () => recordSheet(() => location.hash.length > 2 && (location.hash = '#/')) }, icon('mic'))
const nav = h('nav', { class: 'tabs', 'aria-label': 'Main' }, tabs[0].el, tabs[1].el, talk, tabs[2].el, tabs[3].el)
const top = h('div', { class: 'top' }, h('div', { class: 'name' }, before, title, after), tools)
const page = h('div', { class: 'page' }, back, top, main)
nav.hidden = true
document.body.prepend(page, nav)

async function pick(): Promise<View> {
  const [, page = '', detail = ''] = location.hash.split('/')
  if (await mustSignIn()) return signInView(page === 'settings' && (detail === 'create' || detail === 'reset') ? detail : 'signin')
  if (!page) return todayView()
  if (page === 'month' && (!detail || /^\d{4}-(0[1-9]|1[0-2])$/.test(detail))) return monthView(detail && detail <= dayKey().slice(0, 7) ? detail : dayKey().slice(0, 7))
  if (page === 'day') return dayView(detail)
  if (page === 'find') return findView()
  if (page === 'settings') return settingsView(detail)
  return lostView()
}

let round = 0
let shownDay = dayKey()
let atDoor = false

// ---- Which way a page slides in: from the right going on, from the left going back.
type Place = { hash: string; tab: number; month: string; back?: string; door: boolean }
let here: Place | null = null
const trail: string[] = []
/** The phone's own back gesture already moved the page. */
let swiped = false
addEventListener('popstate', (event) => (swiped = (event as { hasUAVisualTransition?: boolean }).hasUAVisualTransition === true))

const placeOf = (view: View): Place => {
  const hash = location.hash.length > 2 ? location.hash : '#/'
  return { hash, tab: tabs.findIndex((t) => t.name === view.tab), month: hash.split('/')[2] ?? dayKey().slice(0, 7), back: view.back?.href, door: view.door === true }
}
function wayTo(to: Place): 'on' | 'back' {
  const from = here
  const returning = trail.at(-2) === to.hash
  if (returning) trail.pop()
  else if (trail.at(-1) !== to.hash) trail.push(to.hash)
  if (!from) return 'on'
  if (from.door !== to.door) return to.door ? 'back' : 'on'
  if (from.back === to.hash) return 'back'
  if (from.back || to.back) return returning ? 'back' : to.back ? 'on' : to.tab < from.tab ? 'back' : 'on'
  if (from.tab === to.tab) return to.month < from.month ? 'back' : 'on'
  return to.tab < from.tab ? 'back' : 'on'
}

/** Between tabs nothing is further on or further back, so the old page fades and the new one rises gently into its place. */
const FADE = {
  old: [{ opacity: 1 }, { opacity: 0 }], new: [{ opacity: 0, transform: 'translateY(0.875rem)' }, { opacity: 1, transform: 'none' }],
  leave: { duration: 110, easing: 'ease-in' }, come: { duration: 240, delay: 80, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
}
/** The mark behind the open tab glides over from the one before. */
function glide(from: HTMLElement, to: HTMLElement) {
  const a = from.getBoundingClientRect()
  const b = to.getBoundingClientRect()
  to.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(0.2, 0, 0, 1)', pseudoElement: '::before' })
}

/** The old page leaves on one side while the new one comes in from the other. The tab bar stays put. */
function slide(way: 'on' | 'back' | 'tab', change: () => void) {
  // Quick taps: only one old page leaves at a time.
  document.querySelector('.passing')?.remove()
  const { top, left, width } = page.getBoundingClientRect()
  const stood = page.querySelector('.side')?.getBoundingClientRect().top ?? 0
  const old = page.cloneNode(true) as HTMLElement
  old.classList.add('passing')
  old.inert = true
  old.setAttribute('aria-hidden', 'true')
  // Two radio buttons with one name would switch each other off.
  for (const input of old.querySelectorAll('input')) input.removeAttribute('name')
  Object.assign(old.style, { top: `${top}px`, left: `${left}px`, width: `${width}px` })
  document.documentElement.dataset.way = way
  change()
  page.before(old)
  // The side that stays put while scrolling must also leave from where it stood.
  const oldSide = old.querySelector<HTMLElement>('.side')
  if (oldSide && getComputedStyle(oldSide).position === 'sticky') {
    Object.assign(oldSide.style, { position: 'relative', top: '0' })
    oldSide.style.top = `${stood - oldSide.getBoundingClientRect().top}px`
  }
  const side = way === 'on' ? 100 : -100
  const timing = { duration: 280, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' }
  const fades = way === 'tab'
  const coming = fades ? page.animate(FADE.new, { ...FADE.come, fill: 'backwards' }) : page.animate([{ transform: `translateX(${side}vw)` }, { transform: 'none' }], timing)
  if (fades) old.animate(FADE.old, { ...FADE.leave, fill: 'forwards' })
  else old.animate([{ transform: 'none' }, { transform: `translateX(${-side}vw)` }], { ...timing, fill: 'forwards' })
  // A phone that draws slowly must not be left with the page half-way.
  setTimeout(() => {
    old.remove()
    coming.cancel()
  }, fades ? FADE.come.delay + FADE.come.duration : timing.duration)
}

// A page that redraws under a finger would swallow the tap, so a redraw waits until the finger is up. It never waits long.
let pressed = false
addEventListener('pointerdown', () => (pressed = true), true)
for (const end of ['pointerup', 'pointercancel']) addEventListener(end, () => setTimeout(() => (pressed = false)), true)
async function fingerUp() {
  for (let i = 0; pressed && i < 50; i++) await new Promise((next) => setTimeout(next, 30))
}

async function show(moved: boolean) {
  const mine = ++round
  if (moved) stopPlaying()
  let view: View
  try {
    view = await pick()
  } catch (error) {
    console.error('Page could not open', error)
    view = brokenView()
  }
  if (!moved) await fingerUp()
  if (mine !== round) return
  const to = placeOf(view)
  const way = moved ? wayTo(to) : 'on'
  const tabbed = here && !here.back && !to.back && !here.door && !to.door && here.tab !== to.tab
  const slides = moved && here && here.hash !== to.hash && !swiped && !still() && !document.hidden
  here = to
  swiped = false
  if (slides) slide(tabbed ? 'tab' : way, () => draw(view, moved))
  else draw(view, moved)
}

function draw(view: View, moved: boolean) {
  shownDay = dayKey()
  const y = scrollY
  title.textContent = view.title
  atDoor = nav.hidden = view.door === true
  page.classList.toggle('door', atDoor)
  document.title = `${view.title} | Lifelog`
  const parts = (from: number, to?: number) => view.nodes.slice(from, to).filter((n): n is Node => Boolean(n))
  main.className = view.split ? 'split' : ''
  // On a tablet the title stays beside the words with the doodle, so it belongs to that side.
  if (!view.split) main.before(top)
  main.replaceChildren(...(view.split ? [h('div', { class: 'side' }, top, ...parts(0, view.split)), h('div', { class: 'rest' }, ...parts(view.split))] : parts(0)))
  back.hidden = !view.back
  if (view.back) {
    back.href = view.back.href
    back.replaceChildren(icon('back'), view.back.label)
  }
  tools.replaceChildren(...(view.tools ?? []))
  before.replaceChildren(view.around?.[0] ?? '')
  after.replaceChildren(view.around?.[1] ?? '')
  const opened = tabs.find((t) => t.name === view.tab)?.el
  const leaving = tabs.find((t) => t.el.hasAttribute('aria-current'))?.el
  for (const t of tabs) {
    if (t.name === view.tab) t.el.setAttribute('aria-current', 'page')
    else t.el.removeAttribute('aria-current')
  }
  if (opened && leaving && opened !== leaving && !nav.hidden && !still()) glide(leaving, opened)
  scrollTo(0, moved ? 0 : y)
  if (moved) title.focus({ preventScroll: true })
}

let late = false
let soon: ReturnType<typeof setTimeout>
function refresh() {
  // These pages hold what the user is typing, and update themselves.
  if (atDoor || /^#\/(find|settings)/.test(location.hash)) return
  if (isPlaying()) {
    late = true
    return
  }
  clearTimeout(soon)
  soon = setTimeout(() => void show(false), 30)
}

function newDay() {
  if (shownDay !== dayKey()) refresh()
}

onChange(refresh)
// Signed in, signed out, or the password was changed on another phone.
onSync(async () => {
  if (atDoor !== (await mustSignIn())) void show(true)
})
onQuiet(() => {
  if (late) {
    late = false
    refresh()
  }
})
addEventListener('hashchange', () => void show(true))
addEventListener('online', () => void processWaiting())
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return seen()
  void greet()
  newDay()
  void processWaiting()
})
// Left open past midnight, the page moves on to the new day and month by itself.
setInterval(() => {
  newDay()
  if (document.visibilityState === 'visible') seen()
}, 20_000)

async function start() {
  // If the diary cannot open, the first page says so in plain words.
  await loadLook().catch((error) => console.error('Design could not load', error))
  await greet()
  await show(false)
  trail.push(here?.hash ?? '#/')
  sayRefreshed()
  try {
    const lost = await unfinishedRecording()
    if (lost && lost.seconds >= 1) {
      await saveRecording(lost)
      toast('A recording that was cut off last time is saved.')
    } else if (lost) await clearDrafts()
  } catch (error) {
    console.error('Recovery failed', error)
  }
  await processWaiting()
  void startSync()
  // Asks the phone not to clear the diary when space runs low. Settings shows the answer.
  await navigator.storage?.persist?.()
}
void start()

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  type Policies = { createPolicy: (name: string, rules: { createScriptURL: () => string }) => { createScriptURL: (url: string) => string } }
  const policies = (window as { trustedTypes?: Policies }).trustedTypes
  const url = policies ? policies.createPolicy('kwento', { createScriptURL: () => '/sw.js' }).createScriptURL('') : '/sw.js'
  navigator.serviceWorker.register(url).catch((error) => console.error('Offline mode could not start', error))
}
