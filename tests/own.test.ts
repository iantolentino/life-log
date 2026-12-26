import { describe, expect, it } from 'vitest'
import { cleanOwn, ownShapes, readDrawing } from '../src/scene/own.js'
import { cleanScene } from '../src/scene/parts.js'
import { pickScene } from '../src/scene/pick.js'

const answer = (shapes: unknown, flies: unknown = false) => JSON.stringify({ flies, shapes })
const BOX = { fill: 'red', d: 'M10 10 L90 10 L90 90 L10 90 Z' }
const DOT = { fill: 'black', d: 'O 50 50 10' }

describe('a drawing made by the AI', () => {
  it('is made to fit beside the character, whatever size it was drawn', () => {
    for (const size of [0.2, 1, 40]) {
      const d = `M0 0 L${80 * size} 0 L${80 * size} ${60 * size} L0 ${60 * size} Z`
      const own = readDrawing(answer([{ fill: 'red', d }, { fill: 'none', d: `M0 0 L${40 * size} ${30 * size}` }]), 'box')
      expect(own.shapes[0]).toBe('c:M50 53.8 L97 53.8 L97 89 L50 89 Z')
    }
    expect(readDrawing(answer([BOX, DOT], true), 'balloon').shapes[0]).toContain(' 70 ')
  })
  it('understands circles, repeated numbers and text around the answer', () => {
    const own = readDrawing('```json\n' + answer([{ fill: 'pink', d: 'M10,10 90,10 90,90z' }, DOT]) + '\n```', 'x')
    expect(own.shapes).toEqual(['l:M50 42 L97 42 L97 89 Z', 'k:O73.5 65.5 5.9 5.9'])
    expect(ownShapes(own)[1]).toMatch(/^k:M67\.6\d* 65\.5 A5\.9 5\.9 0 1 0 79\.4 65\.5 A/)
  })
  it('refuses an answer with too little in it', () => {
    for (const bad of [answer([]), answer([BOX]), answer('x'), answer([null, 5]), answer([{ d: 'M1 1 L2 2' }, { d: 'M1 1 L2 2' }]), 'sorry', '{}']) expect(() => readDrawing(bad, 'x'), bad).toThrow()
  })
  it('drops everything that is not a plain shape', () => {
    const bad = ['c:M0 0 L200 0', 'x:M0 0 L1 1', 'c:url(#a)', 'c:M0 0 A5 5 0 1 0 9 9', 'c:M0', 'c:L1 1', 'c:M1 1', 'c:M1 1 L', 'c:O5 5 0', 'c:M1 1 L1e9 1', 'c:"/><script>', 'c:M5 5 L' + '1 1 '.repeat(500), 7, null]
    expect(cleanOwn({ name: 'x', shapes: bad })).toBeUndefined()
    expect(cleanOwn({ name: 'x', shapes: [...bad, 'c:M1 1 L9 9'] })).toBeUndefined()
    expect(cleanOwn({ name: '<b>x</b>', shapes: ['c:M1 1 L9 9'] })).toEqual({ name: 'b x b', shapes: ['c:M1 1 L9 9'] })
    expect(cleanOwn({ name: '', shapes: ['c:M1 1 L9 9'] })).toBeUndefined()
  })
  it('stays small enough to save thousands of them', () => {
    const long = `M1 1 ${'L12.5 13.5 '.repeat(50)}`.trim()
    const own = cleanOwn({ name: 'x', shapes: Array.from({ length: 200 }, () => `c:${long}`) })!
    expect(JSON.stringify(own).length).toBeLessThan(2600)
  })
  it('goes through the scene check unchanged, and never appears by itself', () => {
    const plain = pickScene('', new Date())
    const own = readDrawing(answer([BOX, DOT]), 'box')
    expect(cleanScene({ ...plain, own }, plain).own).toEqual(own)
    expect(cleanScene(plain, plain)).not.toHaveProperty('own')
    expect(cleanScene({ ...plain, own: 'x' }, plain)).not.toHaveProperty('own')
  })
})
