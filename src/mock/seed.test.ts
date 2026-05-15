import { describe, expect, it } from 'vitest'
import { inviteCodeFor } from './seed'

describe('inviteCodeFor', () => {
  it('is deterministic and prefixed', () => {
    expect(inviteCodeFor('c_0003')).toMatch(/^INV[0-9A-Z]{6}$/)
    expect(inviteCodeFor('course-xyz-123456')).toBe(inviteCodeFor('course-xyz-123456'))
  })
})

