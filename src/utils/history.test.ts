import { describe, expect, it } from 'vitest'
import type { BrowsingHistoryRecord } from '@/types/models'
import { applyHistoryQuery } from '@/utils/history'

function r(i: number, patch?: Partial<BrowsingHistoryRecord>): BrowsingHistoryRecord {
  const base: BrowsingHistoryRecord = {
    id: `h_${i}`,
    userId: 'u_1',
    targetType: i % 2 === 0 ? 'lesson' : 'course',
    courseId: i % 3 === 0 ? 'c_1' : 'c_2',
    courseTitle: i % 3 === 0 ? '数学' : '英语',
    lessonId: i % 2 === 0 ? `ls_${i}` : undefined,
    lessonTitle: i % 2 === 0 ? `第${i}节` : undefined,
    visitedAt: new Date(2026, 0, 1, 0, 0, i).toISOString(),
    createdAt: new Date(2026, 0, 1, 0, 0, i).toISOString(),
  }
  return { ...base, ...patch }
}

describe('applyHistoryQuery', () => {
  it('paginates and sorts by visitedAt desc', () => {
    const all = [r(1), r(2), r(3)]
    const out = applyHistoryQuery(all, { page: 1, pageSize: 2 })
    expect(out.total).toBe(3)
    expect(out.items).toHaveLength(2)
    expect(out.items[0]!.visitedAt >= out.items[1]!.visitedAt).toBe(true)
  })

  it('filters by targetType and keyword', () => {
    const all = [r(1), r(2), r(3, { courseTitle: '计算机网络', courseId: 'c_9' })]
    const out1 = applyHistoryQuery(all, { page: 1, pageSize: 20, targetType: 'lesson' })
    expect(out1.items.every((x) => x.targetType === 'lesson')).toBe(true)

    const out2 = applyHistoryQuery(all, { page: 1, pageSize: 20, q: '网络' })
    expect(out2.total).toBe(1)
    expect(out2.items[0]!.courseId).toBe('c_9')
  })
})

