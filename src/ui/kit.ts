import { h, s } from '../dom.js'

const PATHS = {
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5 11a7 7 0 0 0 14 0M12 18v3',
  pen: 'M4 20l1.200-4.800L15.700 4.700a2 2 0 0 1 2.800 0l.8.8a2 2 0 0 1 0 2.800L8.800 18.800ZM13.300 7.100l3.600 3.600',
  today: 'M4 18h16M7 18a5 5 0 0 1 10 0M12 9V6M5.500 12l-1.500-1.500M18.500 12l1.500-1.500',
  month: 'M4 6h16v14H4ZM4 10h16M8 3v4M16 3v4',
  find: 'M10.500 4a6.500 6.500 0 1 0 0 13a6.500 6.500 0 0 0 0-13ZM15.500 15.500L20 20',
  settings: 'M4 7h9M17 7h3M15 5v4M4 17h3M11 17h9M9 15v4',
  back: 'M14 5l-7 7l7 7',
  next: 'M10 5l7 7l-7 7',
  heart: 'M12 20C4 14 3 10 4.500 7.500C6.500 4.500 10.500 5 12 8C13.500 5 17.500 4.500 19.500 7.500C21 10 20 14 12 20Z',
  play: 'M8 5l11 7l-11 7Z',
  pause: 'M8 5v14M16 5v14',
  stop: 'M7 7h10v10H7Z',
  save: 'M12 4v11M7 10l5 5l5-5M5 20h14',
  bin: 'M4 7h16M9 7V5.500a1.500 1.500 0 0 1 1.500-1.500h3a1.500 1.500 0 0 1 1.500 1.500V7M6 7l.8 11.700a2 2 0 0 0 2 1.800h6.400a2 2 0 0 0 2-1.800L18 7M10 11v5.500M14 11v5.500',
  check: 'M5 12.500l4.500 4.500L19 7',
  share: 'M12 15V4M8 7.500l4-4l4 4M8 11H5v9h14v-9h-3',
  sun: 'M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8ZM12 3v1.500M12 19.500V21M3 12h1.500M19.500 12H21M5.600 5.600l1 1M17.400 17.400l1 1M5.600 18.400l1-1M17.400 6.600l1-1',
  moon: 'M19.500 14.500A8 8 0 1 1 9.500 4.500a6.500 6.500 0 0 0 10 10Z',
  eye: 'M2.500 12C5 7.500 8.300 5.500 12 5.500S19 7.500 21.500 12C19 16.500 15.700 18.500 12 18.500S5 16.500 2.500 12ZM12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6Z',
  closed: 'M3 9.500c2.400 3.700 5.400 5.500 9 5.500s6.600-1.800 9-5.500M12 15v3.200M7.200 14l-1.500 2.700M16.800 14l1.500 2.700',
  refresh: 'M19.500 12a7.500 7.500 0 1 1-2.200-5.300L19.500 9M19.500 4v5h-5',
  out: 'M10 5H5v14h5M14 8l4 4l-4 4M18 12H9',
  picture: 'M4 5h16v14H4ZM4 16l5-5l4 4l3-3l4 4M15 9h.01',
} as const

export const icon = (name: keyof typeof PATHS) =>
  s('svg', { viewBox: '0 0 24 24', class: `icon icon-${name}`, 'aria-hidden': 'true' }, s('path', { d: PATHS[name] }))

const live = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' })
let hiding: ReturnType<typeof setTimeout> | undefined
document.body.append(live)

export function toast(message: string) {
  // Open dialogs cover the page, so the message has to sit inside the top one to be seen.
  const dialogs = document.querySelectorAll('dialog[open]')
  ;(dialogs[dialogs.length - 1] ?? document.body).append(live)
  live.textContent = message
  live.classList.add('show')
  clearTimeout(hiding)
  hiding = setTimeout(() => live.classList.remove('show'), 5000)
}

/** An iPhone-style block of rows. */
export const group = (title: string, ...rows: HTMLElement[]) => h('section', { class: 'section' }, title && h('h2', {}, title), h('div', { class: 'group' }, ...rows))
export const rowLink = (label: string, value: string, href: string) =>
  h('a', { class: 'item', href }, h('span', {}, label), h('span', { class: 'value' }, value), icon('next'))

/** Two or three choices side by side, such as Light and Dark. */
/** A choice between a few things side by side. One with a picture shows only the picture. */
export const segments = <T extends string>(name: string, options: [T, string, Node?][], chosen: T, pick: (value: T) => unknown) =>
  h('div', { class: 'segments', role: 'radiogroup', 'aria-label': name }, ...options.map(([value, label, picture]) =>
    h('label', {}, h('input', { type: 'radio', name, value, checked: value === chosen, 'aria-label': label, onChange: () => pick(value) }), h('span', {}, picture ?? label))))

export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// ---- The keyboard
// An iPhone lays its keyboard over the page and moves the page by itself, which can hide what is being typed.
// So while the keyboard is up, a sheet fills exactly the part of the screen that can still be seen.
const root = document.documentElement
const screenPart = window.visualViewport
function showField(field: Element | null) {
  const sheet = field?.closest('dialog.sheet')
  if (!field || !sheet || !root.hasAttribute('data-keys')) return
  const box = (field.closest('.field') ?? field).getBoundingClientRect()
  const all = sheet.getBoundingClientRect()
  const above = box.top - all.top - (sheet.querySelector('.sheet-head')?.clientHeight ?? 0) - 4
  const below = box.bottom - all.bottom + 8
  if (above < 0) sheet.scrollTop += above
  else if (below > 0) sheet.scrollTop += Math.min(above, below)
}
function followKeyboard() {
  if (!screenPart) return
  const typing = document.activeElement?.matches('textarea, input:not([type="checkbox"], [type="radio"], [type="range"])') === true
  root.toggleAttribute('data-keys', typing && screenPart.scale < 1.05 && root.clientHeight - screenPart.height > 120)
  root.style.setProperty('--seen', `${Math.round(screenPart.height)}px`)
  root.style.setProperty('--seen-top', `${Math.max(0, Math.round(screenPart.offsetTop))}px`)
}
screenPart?.addEventListener('scroll', followKeyboard)
screenPart?.addEventListener('resize', () => (followKeyboard(), showField(document.activeElement)))
document.addEventListener('focusin', (event) => (followKeyboard(), showField(event.target as Element)))

export type Sheet = { close: () => void; el: HTMLDialogElement }

export function openSheet(title: string, build: (sheet: Sheet) => (Node | null)[], options: { kind?: string; canClose?: () => boolean; action?: (sheet: Sheet) => HTMLElement } = {}): Sheet {
  const el = h('dialog', { class: `sheet ${options.kind ?? ''}`, 'aria-label': title })
  const y = scrollY
  const sheet: Sheet = {
    el,
    close: () => {
      if (!el.open) return
      if (el.contains(live)) document.body.append(live)
      el.close()
      // An iPhone may have moved the page behind the sheet to make room for the keyboard.
      if (scrollY !== y) scrollTo(0, y)
      // The page works again at once, while the sheet slides back down over it.
      el.setAttribute('aria-hidden', 'true')
      el.classList.add('leaving')
      setTimeout(() => el.remove(), still() ? 0 : 260)
    },
  }
  const ask = () => (options.canClose?.() ?? true) && sheet.close()
  el.addEventListener('cancel', (event) => {
    event.preventDefault()
    ask()
  })
  el.append(
    h('header', { class: 'sheet-head' }, h('button', { class: 'pill cancel', type: 'button', onClick: ask }, options.action ? 'Cancel' : 'Close'), h('h2', {}, title), options.action?.(sheet) ?? h('span')),
    ...build(sheet).filter((x) => x !== null),
  )
  document.body.append(el)
  el.showModal()
  return sheet
}

/** `kind` colors the answer that does something: red for what is lost, green for what is kept. */
export function confirmSheet(title: string, message: string | string[], yes: string, no = 'Keep it', kind: 'delete' | 'save' = 'delete', picture: Node | null = null): Promise<boolean> {
  return new Promise((answer) => {
    const el = h('dialog', { class: 'alert', 'aria-label': title })
    const done = (value: boolean) => {
      el.close()
      el.remove()
      answer(value)
    }
    el.addEventListener('cancel', (event) => {
      event.preventDefault()
      done(false)
    })
    el.append(...(picture ? [h('div', { class: 'thumb' }, picture)] : []), h('h2', {}, title), ...[message].flat().map((line) => h('p', {}, line)),
      h('div', { class: 'answers' }, h('button', { class: 'cancel', type: 'button', onClick: () => done(false) }, no), h('button', { class: kind, type: 'button', onClick: () => done(true) }, yes)))
    document.body.append(el)
    el.showModal()
  })
}

/** Runs one action at a time: shows it's working, blocks a second tap, and says so if it fails. */
export function actionButton(label: string, busy: string, run: () => Promise<void>, kind = 'main') {
  const words = h('span', {}, label)
  const button = h('button', { class: kind, type: 'button' }, words)
  button.addEventListener('click', async () => {
    button.disabled = true
    words.textContent = busy
    try {
      await run()
    } catch (error) {
      console.error(label, error)
      toast(error instanceof DOMException && error.name === 'QuotaExceededError'
        ? 'Your phone is out of space. Free some space, then try again.'
        : `That didn't work. Please try again.`)
    } finally {
      button.disabled = false
      words.textContent = label
    }
  })
  return button
}
