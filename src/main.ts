import '@fontsource-variable/bricolage-grotesque/index.css'
import './style.css'
import { processWaiting } from './ai/process.js'
import { dayKey } from './dates.js'
import { clearDrafts, onChange } from './db.js'
import { h } from './dom.js'
import { saveRecording } from './entries.js'
import { unfinishedRecording } from './recorder.js'
import { isPlaying, onQuiet, stopPlaying } from './ui/entry.js'
import { icon, toast } from './ui/kit.js'
import { settingsView } from './ui/settings.js'
import { brokenView, dayView, findView, lostView, monthView, todayView, type View } from './ui/views.js'

const TABS = [['today', 'Today', '#/'], ['month', 'Month', '#/month'], ['find', 'Find', '#/find'], ['settings', 'Settings', '#/settings']] as const

const title = h('h1', { tabindex: -1 })
const main = h('main', {})
const tabs = TABS.map(([name, label, href]) => ({ name, el: h('a', { href }, icon(name), h('span', {}, label)) }))
document.body.prepend(h('div', { class: 'page' }, title, main), h('nav', { class: 'tabs', 'aria-label': 'Main' }, ...tabs.map((t) => t.el)))

function pick(): Promise<View> | View {
  const [, page = '', detail = ''] = location.hash.split('/')
  if (!page) return todayView()
  if (page === 'month' && (!detail || /^\d{4}-(0[1-9]|1[0-2])$/.test(detail))) return monthView(detail && detail <= dayKey().slice(0, 7) ? detail : dayKey().slice(0, 7))
  if (page === 'day') return dayView(detail)
  if (page === 'find') return findView()
  if (page === 'settings') return settingsView()
  return lostView()
}

let round = 0
let shownDay = dayKey()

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
  if (mine !== round) return
  shownDay = dayKey()
  const y = scrollY
  title.textContent = view.title
  document.title = `${view.title} | Kwento`
  main.replaceChildren(...view.nodes.filter((n): n is Node => Boolean(n)))
  for (const tab of tabs) {
    if (tab.name === view.tab) tab.el.setAttribute('aria-current', 'page')
    else tab.el.removeAttribute('aria-current')
  }
  scrollTo(0, moved ? 0 : y)
  if (moved) title.focus({ preventScroll: true })
}

let late = false
let soon: ReturnType<typeof setTimeout>
function refresh() {
  // These two pages hold what the user is typing, and update themselves.
  if (/^#\/(find|settings)/.test(location.hash)) return
  if (isPlaying()) {
    late = true
    return
  }
  clearTimeout(soon)
  soon = setTimeout(() => void show(false), 30)
}

onChange(refresh)
onQuiet(() => {
  if (late) {
    late = false
    refresh()
  }
})
addEventListener('hashchange', () => void show(true))
addEventListener('online', () => void processWaiting())
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return
  if (shownDay !== dayKey()) refresh()
  void processWaiting()
})

async function start() {
  await show(false)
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
