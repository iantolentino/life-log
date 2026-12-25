import { newPicture, processEntry } from '../ai/process.js'
import { dayKey, isDayKey, longDay } from '../dates.js'
import { getDay, letAppChooseScene, moveEntry, patchEntry, saveScene } from '../db.js'
import { h } from '../dom.js'
import { saveWriting } from '../entries.js'
import { drawScene } from '../scene/draw.js'
import { MAX_THINGS, MOODS, PLACES, SKIES, THINGS, WEATHERS, type Scene } from '../scene/parts.js'
import { pickScene, pickTitle } from '../scene/pick.js'
import { whenOf } from '../ai/process.js'
import type { Entry } from '../types.js'
import { actionButton, confirmSheet, openSheet, toast } from './kit.js'

const askToLeave = (changed: () => boolean, close: () => void) => () => {
  if (!changed()) return true
  void confirmSheet('Leave without saving?', 'What you typed will be lost.', 'Leave', 'Keep writing').then((yes) => yes && close())
  return false
}

const field = (label: string, input: HTMLElement, hint?: string) => h('label', { class: 'field' }, h('span', {}, label), input, hint && h('small', {}, hint))

export function writeSheet(day: string, onSaved: () => void) {
  const words = h('textarea', { rows: 9, maxlength: 20000 })
  const error = h('p', { class: 'error', role: 'alert' })
  const sheet = openSheet(day === dayKey() ? 'Write about today' : `Write about ${longDay(day)}`, (me) => [
    field('What happened?', words), error,
    actionButton('Save entry', 'Saving…', async () => {
      const text = words.value.trim()
      error.textContent = text ? '' : 'Write a few words first.'
      if (!text) return words.focus()
      await saveWriting(text, day)
      me.close()
      toast('Saved on this phone.')
      onSaved()
    }),
  ], { canClose: askToLeave(() => words.value.trim() !== '', () => sheet.close()) })
  words.focus()
}

export function editSheet(entry: Entry) {
  const title = h('input', { type: 'text', value: entry.title, maxlength: 80 })
  const words = h('textarea', { rows: 9, maxlength: 100000, value: entry.text })
  const day = h('input', { type: 'date', value: entry.day, max: dayKey() })
  const error = h('p', { class: 'error', role: 'alert' })
  const changed = () => title.value !== entry.title || words.value !== entry.text || day.value !== entry.day
  const sheet = openSheet('Edit entry', (me) => [
    field('Title', title), field('Words', words), field('Day', day), error,
    actionButton('Save changes', 'Saving…', async () => {
      error.textContent = !isDayKey(day.value) || day.value > dayKey() ? 'Pick today or an earlier day.' : ''
      if (error.textContent) return
      const text = words.value.trim()
      const newWords = text !== entry.text
      const newTitle = title.value.trim() !== entry.title
      const named = title.value.trim()
      await patchEntry(entry.id, (now) => ({
        title: newTitle ? named || pickTitle(text) : now.title,
        titleByYou: newTitle ? named !== '' : now.titleByYou,
        ...(newWords && { text, textByYou: true, todo: text ? 'describe' : null, problem: null }),
      }))
      if (day.value !== entry.day) {
        await moveEntry(entry.id, day.value, { day: day.value, scene: pickScene(text, whenOf({ ...entry, day: day.value })), chosen: false })
        if (!text) await patchEntry(entry.id, () => ({ todo: entry.todo, problem: entry.problem }))
      }
      if (newWords || day.value !== entry.day) void processEntry(entry.id)
      me.close()
      toast('Changes saved.')
      if (day.value !== entry.day) location.hash = `#/day/${day.value}`
    }),
  ], { canClose: askToLeave(changed, () => sheet.close()) })
}

const LABELS: Record<string, string> = { office: 'work', cafe: 'café' }
const nice = (value: string) => (LABELS[value] ?? value).replace(/^./, (c) => c.toUpperCase())

export async function pictureSheet(day: string) {
  const current = await getDay(day)
  if (!current) return
  let scene: Scene = structuredClone(current.scene)
  const stage = h('div', { class: 'stage' })
  const show = () => stage.replaceChildren(drawScene(scene, day))
  show()

  const single = <K extends 'sky' | 'weather' | 'place' | 'mood'>(label: string, key: K, values: readonly Scene[K][]) =>
    h('fieldset', {}, h('legend', {}, label), h('div', { class: 'choices' }, ...values.map((v) =>
      h('label', { class: 'choice' }, h('input', { type: 'radio', name: key, value: v, checked: scene[key] === v, onChange: () => ((scene = { ...scene, [key]: v }), show()) }), h('span', {}, nice(v))))))

  const boxes = THINGS.map((v) => h('input', { type: 'checkbox', value: v, checked: scene.things.includes(v) }))
  const limit = () => boxes.forEach((b) => (b.disabled = !b.checked && scene.things.length >= MAX_THINGS))
  boxes.forEach((b) => b.addEventListener('change', () => {
    const thing = b.value as Scene['things'][number]
    scene = { ...scene, things: b.checked ? [...scene.things, thing] : scene.things.filter((t) => t !== thing) }
    limit()
    show()
  }))
  limit()

  openSheet('Change the picture', (me) => [
    stage,
    h('div', { class: 'row sticky' },
      actionButton('Choose for me', 'Choosing…', async () => {
        await letAppChooseScene(day)
        await newPicture(day)
        const fresh = await getDay(day)
        me.close()
        toast(JSON.stringify(fresh?.scene) === JSON.stringify(current.scene) ? 'The same picture still fits this day best.' : 'Here is a new picture.')
      }, 'plain'),
      actionButton('Use this picture', 'Saving…', async () => {
        await saveScene({ day, scene, chosen: true })
        me.close()
        toast('Picture changed.')
      })),
    single('Place', 'place', PLACES), single('Time', 'sky', SKIES), single('Weather', 'weather', WEATHERS), single('Mood', 'mood', MOODS),
    h('fieldset', {}, h('legend', {}, `Things (up to ${MAX_THINGS})`), h('div', { class: 'choices' }, ...boxes.map((b) => h('label', { class: 'choice' }, b, h('span', {}, nice(b.value)))))),
  ], { kind: 'tall' })
}
