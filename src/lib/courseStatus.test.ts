import { describe, expect, it } from 'vitest'
import { formatCourseStatus } from './courseStatus'

describe('formatCourseStatus', () => {
  it('maps known statuses to Chinese', () => {
    expect(formatCourseStatus('PUBLISHED')).toBe('已发布')
    expect(formatCourseStatus('OFFLINE')).toBe('已下架')
    expect(formatCourseStatus('DRAFT')).toBe('预览中')
  })

  it('never returns English status tokens', () => {
    const out = [formatCourseStatus('PUBLISHED'), formatCourseStatus('OFFLINE'), formatCourseStatus('DRAFT')].join(' ')
    expect(out).not.toMatch(/PUBLISHED|OFFLINE|DRAFT/)
  })
})

