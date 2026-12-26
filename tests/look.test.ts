import { describe, expect, it } from 'vitest'
import { ACT_NAMES, actOf, doodleWords, GROUPS, sceneFor } from '../src/doodle/acts.js'
import { cleanLook, contrast, DESIGNS, FIRST_LOOK, PALETTES, shades, type Colors } from '../src/doodle/look.js'
import { MOODS, PLACES, THINGS, type Scene } from '../src/scene/parts.js'

const plain: Scene = { sky: 'day', weather: 'rain', place: 'home', things: [], mood: 'calm' }

describe('what gets drawn', () => {
  it('draws the activity the user picked, every time', () => {
    for (const name of ACT_NAMES) expect(actOf(sceneFor(name, 'happy', plain))).toBe(name)
  })
  it('has a drawing for every place and thing the AI can answer with', () => {
    for (const place of PLACES) expect(ACT_NAMES).toContain(actOf({ ...plain, weather: 'clear', place }))
    for (const thing of THINGS) for (const mood of MOODS) expect(ACT_NAMES).toContain(actOf({ ...plain, things: [thing], mood }))
  })
  it('lists every activity once in the sheet where the user picks one', () => {
    expect(ACT_NAMES).toHaveLength(74)
    expect(GROUPS.flatMap(([, names]) => names).sort()).toEqual([...ACT_NAMES].sort())
  })
  it('shows the AI\'s own drawing instead of a ready-made one', () => {
    expect(doodleWords({ ...plain, own: { name: 'giraffe', shapes: ['c:M50 50 L60 60'] } })).toBe('Doodle: giraffe. Raining. Mood: calm.')
  })
  it('shows the first thing mentioned, and rain when nothing else happened', () => {
    expect(actOf({ ...plain, things: ['cake', 'cat'] })).toBe('cake')
    expect(actOf(plain)).toBe('rain')
  })
})

describe('designs', () => {
  it('falls back to the first design when the saved one is unknown', () => {
    expect(cleanLook(undefined)).toEqual(FIRST_LOOK)
    expect(cleanLook({ calendar: 'toString', character: 'cat', colors: 7, font: 'constructor', theme: 'pink' })).toEqual(FIRST_LOOK)
    expect(cleanLook({ font: 'caveat', theme: 'dark' })).toMatchObject({ font: 'caveat', theme: 'dark' })
  })
  it('looks different in light and dark, whatever the colors', () => {
    for (const key of Object.keys(PALETTES) as Colors[]) expect(shades(key, true).paper, key).not.toBe(shades(key, false).paper)
  })
  it('has 16 different ready-made designs', () => {
    expect(new Set(DESIGNS.map((d) => d.calendar + d.character + d.colors)).size).toBe(16)
  })
  it('keeps text readable in every palette, by day and by night', () => {
    for (const key of Object.keys(PALETTES) as Colors[]) for (const night of [false, true]) {
      const { vars } = shades(key, night)
      for (const ground of ['--paper', '--card', '--skin', '--wash', '--t0', '--t1', '--t2', '--t3', '--t4']) expect(contrast(vars['--ink'], vars[ground]), `${key} ink on ${ground}, night ${night}`).toBeGreaterThan(4.5)
      for (const ground of ['--paper', '--card', '--skin']) {
        expect(contrast(vars['--soft'], vars[ground]), `${key} soft on ${ground}, night ${night}`).toBeGreaterThan(4.5)
        expect(contrast(vars['--danger'], vars[ground]), `${key} danger on ${ground}, night ${night}`).toBeGreaterThan(4.5)
      }
      for (const [text, ground] of [['--on-save', '--save'], ['--on-danger', '--danger'], ['--danger', '--danger-wash'], ['--ink', '--calm']]) expect(contrast(vars[text], vars[ground]), `${key} ${text} on ${ground}, night ${night}`).toBeGreaterThan(4.5)
    }
  })
})
