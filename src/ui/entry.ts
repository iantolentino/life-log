import { align } from '../align.js'
import { account } from '../accounts.js'
import { newPicture } from '../ai/process.js'
import { clock, length, longDay } from '../dates.js'
import { deleteEntry, getAudio, patchEntry } from '../db.js'
import { h } from '../dom.js'
import { feelWords } from '../scene/feel.js'
import type { Entry } from '../types.js'
import { editSheet } from './edit.js'
import { confirmSheet, icon, toast } from './kit.js'
import { statusLine } from './status.js'

let speed = 1
const SPEEDS = [1, 1.25, 1.5, 2]

/** Only one recording plays at a time. */
let playing: HTMLAudioElement | null = null
export const isPlaying = () => playing !== null && !playing.paused
let whenQuiet = () => {}
export const onQuiet = (fn: () => void) => void (whenQuiet = fn)
export const stopPlaying = () => playing?.pause()

export function entryCard(entry: Entry) {
  const tokens = align(entry.text, entry.words)
  const spans = tokens.map((t) => (t.at === null ? null : h('span', {}, t.text)))
  const words = h('p', { class: 'words' }, ...tokens.map((t, i) => spans[i] ?? t.text))
  const player = entry.kind === 'voice' ? voicePlayer(entry, tokens.map((t) => t.at), spans, words) : null

  const heart = h('button', { class: `quiet round ${entry.favorite ? 'on' : ''}`, type: 'button', 'aria-pressed': String(entry.favorite), 'aria-label': 'Favorite' }, icon('heart'))
  heart.addEventListener('click', () => patchEntry(entry.id, (now) => ({ favorite: !now.favorite })))
  const remove = async () => {
    if (!(await confirmSheet('Delete this entry?', account().online ? 'The words and the recording will be gone for good, also from your online copy.' : 'The words and the recording will be gone for good.', 'Delete entry'))) return
    stopPlaying()
    await deleteEntry(entry.id)
    // The day is told by what is left.
    void newPicture(entry.day)
    toast('Entry deleted.')
  }

  return h('article', { class: 'entry' },
    h('header', {}, h('div', {}, h('h2', {}, entry.title), h('p', { class: 'hint' }, `${clock(entry.createdAt)}${entry.kind === 'voice' ? `, ${length(entry.seconds)}` : ', written'}`)), heart),
    player,
    statusLine(entry),
    entry.cutShort && h('p', { class: 'status' }, 'The end of this recording may be missing. Listen to check.'),
    entry.text ? words : null,
    entry.feel ? h('p', { class: 'tags' }, ...feelWords(entry.feel).map((w) => h('span', {}, w))) : null,
    h('div', { class: 'row end' },
      h('button', { class: 'quiet round', type: 'button', 'aria-label': 'Edit', title: 'Edit', onClick: () => editSheet(entry) }, icon('pen')),
      h('button', { class: 'quiet round bin', type: 'button', 'aria-label': 'Delete', title: 'Delete', onClick: remove }, icon('bin'))))
}

function voicePlayer(entry: Entry, times: (number | null)[], spans: (HTMLElement | null)[], words: HTMLElement) {
  const audio = new Audio()
  const total = Math.max(entry.seconds, 0.1)
  const bars = entry.levels.map((level) => {
    const bar = h('i')
    bar.style.height = `${12 + level * 88}%`
    return bar
  })
  const seek = h('input', { type: 'range', min: 0, max: total, step: 0.1, value: 0, 'aria-label': 'Place in the recording' })
  const now = h('span', { class: 'hint' }, length(0))
  const button = h('button', { class: 'main round', type: 'button', 'aria-label': 'Play' }, icon('play'))
  const rate = h('button', { class: 'quiet', type: 'button', 'aria-label': `Speed ${speed}` }, `${speed}×`)
  let frame = 0
  let lit: HTMLElement | null = null

  const paint = () => {
    const at = audio.currentTime
    seek.value = String(at)
    now.textContent = length(at)
    bars.forEach((bar, i) => bar.classList.toggle('done', i / bars.length < at / total))
    let current: HTMLElement | null = null
    for (let i = 0; i < times.length; i++) {
      const t = times[i]
      if (t === null) continue
      if (t > at + 0.05) break
      current = spans[i]
    }
    if (current !== lit) {
      lit?.classList.remove('now')
      current?.classList.add('now')
      lit = current
    }
  }
  const loop = () => {
    paint()
    frame = requestAnimationFrame(loop)
  }
  const quiet = () => {
    cancelAnimationFrame(frame)
    button.replaceChildren(icon('play'))
    button.setAttribute('aria-label', 'Play')
    // The page may have waited to redraw so it wouldn't cut the sound off.
    if (playing === audio) whenQuiet()
  }
  audio.addEventListener('pause', quiet)
  audio.addEventListener('ended', () => {
    lit?.classList.remove('now')
    lit = null
  })

  const load = async () => {
    if (audio.src) return true
    const found = await getAudio(entry.id)
    if (!found) return false
    audio.src = URL.createObjectURL(new Blob([found.data], { type: found.type }))
    return true
  }
  const play = async () => {
    try {
      if (!(await load())) return toast('This recording is on the phone that made it. Only the words are copied.')
      if (playing !== audio) playing?.pause()
      playing = audio
      audio.playbackRate = speed
      await audio.play()
      button.replaceChildren(icon('pause'))
      button.setAttribute('aria-label', 'Pause')
      cancelAnimationFrame(frame)
      loop()
    } catch (error) {
      console.error('Playback failed', error)
      toast('This recording could not be played.')
    }
  }
  const jump = async (to: number) => {
    if (!(await load())) return
    audio.currentTime = to
    paint()
  }
  button.addEventListener('click', () => (audio.paused ? void play() : audio.pause()))
  seek.addEventListener('input', () => void jump(Number(seek.value)))
  words.addEventListener('click', (event) => {
    const i = spans.indexOf(event.target as HTMLElement)
    const t = times[i]
    if (i >= 0 && t !== null && t !== undefined) void jump(t).then(play)
  })
  rate.addEventListener('click', () => {
    speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]
    audio.playbackRate = speed
    rate.textContent = `${speed}×`
    rate.setAttribute('aria-label', `Speed ${speed}`)
  })
  return h('div', { class: 'player' }, button,
    h('div', { class: 'track' }, h('div', { class: 'bars', 'aria-hidden': 'true' }, ...bars), seek), now, rate)
}

export const entryRow = (entry: Entry, picture: SVGElement | null) =>
  h('a', { class: 'entry-row', href: `#/day/${entry.day}` },
    h('span', { class: 'thumb' }, picture),
    h('span', { class: 'row-text' }, h('strong', {}, entry.title), h('span', { class: 'hint' }, longDay(entry.day)), entry.text && h('span', { class: 'peek' }, entry.text.slice(0, 120))))
