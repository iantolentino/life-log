import { expect, it } from 'vitest'
import { addDays, weekOf } from '../src/dates.js'

it('runs a week from Monday to Sunday, also across a new year', () => {
  const week = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']
  for (const day of week) expect(weekOf(day)).toEqual(week)
  expect(weekOf('2027-01-04')[0]).toBe('2027-01-04')
})
it('counts days back over the end of a month', () => {
  expect(addDays('2028-03-01', -1)).toBe('2028-02-29')
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
})
