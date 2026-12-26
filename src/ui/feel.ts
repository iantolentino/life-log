import { moodFace, weatherPicture } from '../doodle/draw.js'
import { h } from '../dom.js'
import { cleanFeel, EMOTION_NAMES, nice, type Emotion, type Feel } from '../scene/feel.js'
import { MOODS, type Scene } from '../scene/parts.js'
import { look } from './theme.js'

/** Weather, mood and emotions, all in view and all optional. A second tap takes a choice back. */
export function feelPicker(start?: Feel) {
  let weather = start?.weather ?? null
  let mood = start?.mood ?? null
  const emotions = new Set<Emotion>(start?.emotions)
  const updates: (() => void)[] = []
  const toggle = (label: string, kind: string, on: () => boolean, flip: () => void, picture?: SVGElement) => {
    const button = h('button', { class: kind, type: 'button', onClick: () => (flip(), updates.forEach((u) => u())) }, picture ?? null, h('span', {}, label))
    const update = () => button.setAttribute('aria-pressed', String(on()))
    updates.push(update)
    update()
    return button
  }
  const part = (title: string, kind: string, ...buttons: HTMLElement[]) =>
    h('div', { class: 'part', role: 'group', 'aria-label': title }, h('h3', {}, title), h('div', { class: kind }, ...buttons))
  const skies: Scene['weather'][] = ['sunny', 'cloudy', 'rain', 'windy']
  const el = h('section', { class: 'feel' }, h('p', { class: 'hint' }, 'You can skip all of these.'),
    part('Weather', 'tiles skies', ...skies.map((w) => toggle(nice(w), 'tile', () => weather === w, () => (weather = weather === w ? null : w), weatherPicture(w)))),
    part('Mood', 'tiles', ...MOODS.map((m) => toggle(nice(m), 'tile', () => mood === m, () => (mood = mood === m ? null : m), moodFace(m, look().character)))),
    part('Emotions', 'tiles chips', ...EMOTION_NAMES.map((e) => toggle(nice(e), 'chip', () => emotions.has(e), () => void (emotions.delete(e) || emotions.add(e))))))
  return { el, value: () => cleanFeel({ weather, mood, emotions: [...emotions] }) }
}
