import { describe, expect, it } from 'vitest'
import { readJson, removeKey, writeJson } from './storage'

describe('storage', () => {
  it('writes and reads json', () => {
    writeJson('t:key', { a: 1 })
    expect(readJson('t:key', { a: 0 })).toEqual({ a: 1 })
    removeKey('t:key')
    expect(readJson('t:key', { a: 2 })).toEqual({ a: 2 })
  })

  it('falls back on invalid json', () => {
    localStorage.setItem('t:bad', '{')
    expect(readJson('t:bad', { ok: true })).toEqual({ ok: true })
    removeKey('t:bad')
  })
})

