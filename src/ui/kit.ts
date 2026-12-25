import { h, s } from '../dom.js'

const PATHS = {
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5 11a7 7 0 0 0 14 0M12 18v3',
  pen: 'M4 20l1-4L16 5l3 3L8 19l-4 1ZM14 7l3 3',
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
  bin: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  check: 'M5 12.500l4.500 4.500L19 7',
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

export type Sheet = { close: () => void; el: HTMLDialogElement }

export function openSheet(title: string, build: (sheet: Sheet) => (Node | null)[], options: { kind?: string; canClose?: () => boolean; action?: (sheet: Sheet) => HTMLElement } = {}): Sheet {
  const el = h('dialog', { class: `sheet ${options.kind ?? ''}`, 'aria-label': title })
  const sheet: Sheet = {
    el,
    close: () => {
      if (el.contains(live)) document.body.append(live)
      el.close()
      el.remove()
    },
  }
  const ask = () => (options.canClose?.() ?? true) && sheet.close()
  el.addEventListener('cancel', (event) => {
    event.preventDefault()
    ask()
  })
  el.append(
    h('header', { class: 'sheet-head' }, h('button', { class: 'text', type: 'button', onClick: ask }, options.action ? 'Cancel' : 'Close'), h('h2', {}, title), options.action?.(sheet) ?? h('span')),
    ...build(sheet).filter((x) => x !== null),
  )
  document.body.append(el)
  el.showModal()
  return sheet
}

export function confirmSheet(title: string, message: string, yes: string, no = 'Keep it'): Promise<boolean> {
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
    el.append(h('h2', {}, title), h('p', {}, message),
      h('div', { class: 'answers' }, h('button', { type: 'button', onClick: () => done(false) }, no), h('button', { class: 'danger', type: 'button', onClick: () => done(true) }, yes)))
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
