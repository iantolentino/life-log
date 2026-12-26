import { describe, expect, it } from 'vitest'
import { betterEmail, isEmail } from '../src/email.js'

describe('checking an email', () => {
  it('accepts whole emails and refuses unfinished ones', () => {
    for (const good of ['a@b.co', 'first.last+tag@mail.example.com', 'x@icloud.com']) expect(isEmail(good), good).toBe(true)
    for (const bad of ['', 'a', 'a@', 'a@b', 'a@b.', 'a b@c.com', 'a@b..com', '@b.com', 'a@b@c.com']) expect(isEmail(bad), bad).toBe(false)
  })
  it('spots a mistyped service and leaves the rest alone', () => {
    expect(betterEmail('me@gmial.com')).toBe('me@gmail.com')
    expect(betterEmail('me@Gmail.con')).toBe('me@gmail.com')
    expect(betterEmail('me@gmail.com')).toBeNull()
    expect(betterEmail('me@company.co')).toBeNull()
    expect(betterEmail('constructor')).toBeNull()
  })
})
