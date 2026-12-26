import { newPicture, processEntry } from '../ai/process.js'
import { dayKey, fromKey, isDayKey, longDay, monthName, moveMonth, shortDay } from '../dates.js'
import { daysBetween, getDay, letAppChooseScene, moveEntry, patchEntry, saveScene } from '../db.js'
import { h } from '../dom.js'
import { saveWriting } from '../entries.js'
import { act, actOf, GROUPS, sceneFor, type ActName } from '../doodle/acts.js'
import { doodle, moodFace, weatherPicture } from '../doodle/draw.js'
import { MOODS, type Scene } from '../scene/parts.js'
import { pickScene, pickTitle } from '../scene/pick.js'
import { whenOf } from '../ai/process.js'
import { feelWords, nice, withFeel } from '../scene/feel.js'
import type { Entry } from '../types.js'
import { feelPicker } from './feel.js'
import { actionButton, confirmSheet, icon, openSheet, toast } from './kit.js'
import { look } from './theme.js'

const askToLeave = (changed: () => boolean, close: () => void) => () => {
  if (!changed()) return true
  void confirmSheet('Leave without saving?', 'What you typed will be lost.', 'Leave', 'Keep writing').then((yes) => yes && close())
  return false
}

const field = (label: string, input: HTMLElement, hint?: string) => h('label', { class: 'field' }, h('span', {}, label), input, hint && h('small', {}, hint))

export function writeSheet(day: string, onSaved: () => void) {
  const words = h('textarea', { rows: 5, maxlength: 20000 })
  const feel = feelPicker()
  const error = h('p', { class: 'error', role: 'alert' })
  const sheet = openSheet(day === dayKey() ? 'Write about today' : shortDay(day), () => [field('What happened?', words), error, feel.el], {
    canClose: askToLeave(() => words.value.trim() !== '' || feel.value() !== undefined, () => sheet.close()),
    action: (me) => actionButton('Save', 'Saving…', async () => {
      const text = words.value.trim()
      error.textContent = text ? '' : 'Write a few words first.'
      if (!text) return words.focus()
      await saveWriting(text, day, feel.value())
      me.close()
      toast('Saved on this phone.')
      onSaved()
    }, 'pill save'),
  })
  words.focus({ preventScroll: true })
}

export function editSheet(entry: Entry) {
  const title = h('input', { type: 'text', value: entry.title, maxlength: 80 })
  const words = h('textarea', { rows: 6, maxlength: 100000, value: entry.text })
  const feel = feelPicker(entry.feel)
  const felt = () => feelWords(feel.value()).join() !== feelWords(entry.feel).join()
  const day = h('input', { type: 'date', value: entry.day, max: dayKey() })
  const error = h('p', { class: 'error', role: 'alert' })
  const changed = () => title.value !== entry.title || words.value !== entry.text || day.value !== entry.day || felt()
  const sheet = openSheet('Edit entry', () => [field('Title', title), field('Words', words), field('Day', day), error, feel.el], {
    canClose: askToLeave(changed, () => sheet.close()),
    action: (me) => actionButton('Save', 'Saving…', async () => {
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
        ...(felt() && { feel: feel.value(), ...(text && { todo: 'describe', problem: null }) }),
      }))
      // Shown right away on a doodle the user chose, and on a recording that is not written down yet.
      const now = await getDay(entry.day)
      if (felt() && now && (!text || now.chosen)) await saveScene({ ...now, scene: withFeel(now.scene, [feel.value()]) })
      if (day.value !== entry.day) {
        await moveEntry(entry.id, day.value, { day: day.value, scene: pickScene(text, whenOf({ ...entry, day: day.value })), chosen: false })
        if (!text) await patchEntry(entry.id, () => ({ todo: entry.todo, problem: entry.problem }))
      }
      if (newWords || felt() || day.value !== entry.day) void processEntry(entry.id)
      me.close()
      toast('Changes saved.')
      if (day.value !== entry.day) location.hash = `#/day/${day.value}`
    }, 'pill save'),
  })
}

export async function pictureSheet(day: string) {
  const current = await getDay(day)
  if (!current) return
  const who = look().character
  // "own" is the AI's own drawing for this day, which can be kept while the mood or weather changes.
  const before: ActName | 'own' = current.scene.own ? 'own' : actOf(current.scene)
  let doing = before
  let mood = current.scene.mood
  let weather: Scene['weather'] | null = null
  const scene = (): Scene => {
    const base = doing === before || doing === 'own' ? { ...current.scene, mood } : sceneFor(doing, mood, current.scene)
    return weather && doing !== 'rain' ? { ...base, weather } : base
  }
  const stage = h('div', { class: 'stage small' })
  const show = () => stage.replaceChildren(doodle(scene(), day, { who, size: 'm', moving: true }))
  show()
  const pick = (group: string, name: string, on: boolean, picture: SVGElement, choose: () => void) =>
    h('label', { class: 'pick' }, h('input', { type: 'radio', name: group, checked: on, 'aria-label': name, onChange: () => (choose(), show()) }), h('span', { class: 'face' }, picture, h('b', {}, name)))

  openSheet('Change the doodle', (me) => [
    stage,
    h('section', { class: 'section' }, h('h2', {}, 'How it felt'), h('div', { class: 'designs four', role: 'radiogroup', 'aria-label': 'How it felt' },
      ...MOODS.map((m) => pick('mood', nice(m), m === mood, moodFace(m, who), () => (mood = m))))),
    h('section', { class: 'section' }, h('h2', {}, 'Weather'), h('div', { class: 'designs four', role: 'radiogroup', 'aria-label': 'Weather' },
      ...(['clear', 'sunny', 'cloudy', 'windy'] as const).map((w) => pick('weather', w === 'clear' ? 'None' : nice(w), w === current.scene.weather, weatherPicture(w), () => (weather = w))))),
    h('section', { class: 'section' }, h('h2', {}, 'What you did'), h('div', { class: 'groups', role: 'radiogroup', 'aria-label': 'What you did' },
      ...(current.scene.own ? [h('h3', {}, 'Drawn for this day'), h('div', { class: 'designs three' }, pick('act', nice(current.scene.own.name), true, doodle(current.scene, day, { who }), () => (doing = 'own')))] : []),
      ...GROUPS.flatMap(([title, names]) => [h('h3', {}, title), h('div', { class: 'designs three' },
        ...names.map((name) => pick('act', act(name).name, name === doing, doodle(sceneFor(name, 'calm', current.scene), name, { who }), () => (doing = name))))]))),
    actionButton('Let the app choose', 'Choosing…', async () => {
      await letAppChooseScene(day)
      await newPicture(day)
      const fresh = await getDay(day)
      me.close()
      toast(JSON.stringify(fresh?.scene) === JSON.stringify(current.scene) ? 'The same doodle still fits this day best.' : 'Here is a new doodle.')
    }, 'plain'),
  ], {
    kind: 'tall',
    action: (me) => actionButton('Use', 'Saving…', async () => {
      await saveScene({ day, scene: scene(), chosen: true })
      me.close()
      toast('Doodle changed.')
    }, 'pill save'),
  })
}

/** A small calendar to tap a day in. Days with a story have a dot. */
export function otherDaySheet(month: string) {
  const today = dayKey()
  const title = h('h3', { 'aria-live': 'polite' })
  const grid = h('div', { class: 'days' })
  const show = async (to: string) => {
    month = to
    const has = new Set((await daysBetween(`${month}-01`, `${month}-31`)).map((d) => d.day))
    if (month !== to) return
    const first = fromKey(`${month}-01`)
    title.textContent = monthName(month)
    after.disabled = month >= today.slice(0, 7)
    grid.replaceChildren(...Array.from({ length: new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate() }, (_, i) => {
      const key = `${month}-${String(i + 1).padStart(2, '0')}`
      const day = h('button', { type: 'button', disabled: key > today, class: has.has(key) ? 'has' : '', 'aria-label': `${longDay(key)}${has.has(key) ? ', has a story' : ''}`, onClick: () => {
        sheet.close()
        location.hash = `#/day/${key}`
      } }, String(i + 1))
      if (key === today) day.setAttribute('aria-current', 'date')
      if (!i) day.style.gridColumnStart = String(first.getDay() + 1)
      return day
    }))
  }
  const before = h('button', { class: 'round', type: 'button', 'aria-label': 'Month before', onClick: () => show(moveMonth(month, -1)) }, icon('back'))
  const after = h('button', { class: 'round', type: 'button', 'aria-label': 'Month after', onClick: () => show(moveMonth(month, 1)) }, icon('next'))
  const sheet = openSheet('Select date', () => [h('div', { class: 'heading' }, before, title, after),
    h('div', { class: 'days names', 'aria-hidden': 'true' }, ...['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((x) => h('span', {}, x))), grid])
  void show(month)
}
