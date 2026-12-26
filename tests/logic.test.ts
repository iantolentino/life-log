import { describe, expect, it } from 'vitest'
import { align } from '../src/align.js'
import { dayKey, isDayKey, moveMonth } from '../src/dates.js'
import { readDescription, SCHEMA, SYSTEM } from '../src/ai/prompt.js'
import { squeeze } from '../src/recorder.js'
import { cleanScene } from '../src/scene/parts.js'
import { doodleWords } from '../src/doodle/acts.js'
import { pickScene, pickTitle } from '../src/scene/pick.js'

const evening = new Date(2026, 11, 25, 21, 0)
const plain = pickScene('', evening)

describe('choosing a picture without AI', () => {
  it('reads Tagalog and English in one entry', () => {
    const scene = pickScene('Umuulan kanina pero masaya, nag coffee kami ng barkada sa cafe', evening)
    expect(scene).toMatchObject({ weather: 'rain', place: 'cafe', mood: 'happy' })
    expect(scene.things).toEqual(['umbrella', 'cup', 'friends'])
  })
  it('draws the sun when the day was sunny, and work when it was productive', () => {
    const scene = pickScene('Sunny Productive day', evening)
    expect(scene).toMatchObject({ weather: 'sunny', place: 'office', mood: 'proud' })
    expect(doodleWords(scene)).toBe('Doodle: working. Sunny. Mood: proud.')
    expect(pickScene('Went out last Sunday', evening).weather).toBe('clear')
  })
  it('matches whole words only', () => {
    expect(pickScene('The education category was carefully catalogued', evening).things).toEqual([])
  })
  it('uses the time of day when the words say nothing', () => {
    expect(plain.sky).toBe('night')
    expect(pickScene('', new Date(2026, 0, 1, 7)).sky).toBe('morning')
  })
  it('never uses more than three things', () => {
    expect(pickScene('cat dog cake book phone car bike', evening).things).toHaveLength(3)
  })
})

describe('reading an AI answer', () => {
  it('accepts JSON with text around it', () => {
    const { title, scene } = readDescription('Sure!\n```json\n{"title":"\\"Beach day.\\"","sky":"sunset","weather":"clear","place":"sea","things":["boat","dog"],"mood":"happy"}\n```', plain)
    expect(title).toBe('Beach day')
    expect(scene).toEqual({ sky: 'sunset', weather: 'clear', place: 'sea', things: ['boat', 'dog'], mood: 'happy' })
  })
  it('drops values that are not on the lists', () => {
    const { scene } = readDescription('{"title":"Hi","sky":"<script>","place":"moon","things":["dragon","cat","cat","dog","cup","book"],"mood":1}', plain)
    expect(scene).toEqual({ ...plain, things: ['cat', 'dog', 'cup'] })
  })
  it('asks for the summary before the picture, and says what each choice draws', () => {
    expect(Object.keys(SCHEMA.properties)).toEqual(['summary', 'title', 'sky', 'weather', 'place', 'things', 'mood'])
    expect(SCHEMA.required).toEqual(Object.keys(SCHEMA.properties))
    expect(SYSTEM).toContain('meal (eating)')
    expect(SYSTEM).toContain('dumbbell (exercise)')
    expect(SYSTEM).toContain('sea (at the sea)')
  })

  it('keeps a short summary of the day, and works without one', () => {
    expect(readDescription('{"title":"Hi","summary":" I cooked.\\n Then I slept. "}', plain).summary).toBe('I cooked. Then I slept.')
    expect(readDescription('{"title":"Hi","summary":7}', plain).summary).toBe('')
  })
  it('refuses an answer with no title', () => {
    expect(() => readDescription('{"title":"  "}', plain)).toThrow()
    expect(() => readDescription('I cannot do that', plain)).toThrow()
  })
  it('makes any broken scene drawable', () => {
    expect(cleanScene(null, plain)).toEqual(plain)
  })
})

describe('titles, times and words', () => {
  it('makes a short title from the first sentence', () => {
    expect(pickTitle('Went to the market. Then home.')).toBe('Went to the market')
    expect(pickTitle('one two three four five six seven eight')).toBe('one two three four five six seven…')
    expect(pickTitle('   ')).toBe('Untitled')
  })
  it('keeps late-night entries on the day the phone shows', () => {
    expect(dayKey(new Date(2026, 11, 25, 23, 59))).toBe('2026-12-25')
    expect(dayKey(new Date(2026, 11, 26, 0, 1))).toBe('2026-12-26')
  })
  it('rejects days that do not exist and crosses years', () => {
    expect(isDayKey('2026-02-30')).toBe(false)
    expect(isDayKey('2028-02-29')).toBe(true)
    expect(moveMonth('2026-01', -1)).toBe('2025-12')
    expect(moveMonth('2026-12', 1)).toBe('2027-01')
  })
  it('still lines up words after a small edit', () => {
    const words = ['I', 'saw', 'Ana', 'today'].map((w, i) => ({ w, s: i, e: i + 1 }))
    expect(align('I saw Anna, today!', words).filter((t) => t.text.trim()).map((t) => t.at)).toEqual([0, 1, null, 3])
  })
  it('squeezes a long sound wave but keeps its loudest parts', () => {
    const out = squeeze([...Array(600).fill(0.1), 0.9])
    expect(out).toHaveLength(60)
    expect(Math.max(...out)).toBe(0.9)
  })
})
