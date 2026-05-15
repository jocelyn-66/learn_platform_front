import type { BrowsingHistoryRecord, HistoryTargetType } from '@/types/models'

export type HistoryQuery = {
  page: number
  pageSize: number
  targetType?: HistoryTargetType | 'all'
  courseId?: string | 'all'
  q?: string
  since?: string | null
  until?: string | null
}

export function applyHistoryQuery(
  all: BrowsingHistoryRecord[],
  query: HistoryQuery,
): { total: number; items: BrowsingHistoryRecord[]; courseOptions: Array<{ id: string; title: string }> } {
  const type = query.targetType ?? 'all'
  const courseId = query.courseId ?? 'all'
  const s = (query.q ?? '').trim().toLowerCase()
  const since = query.since ? Date.parse(query.since) : null
  const until = query.until ? Date.parse(query.until) : null

  const normalized = all
    .filter((r) => {
      if (type !== 'all' && r.targetType !== type) return false
      if (courseId !== 'all' && r.courseId !== courseId) return false
      if (since && Date.parse(r.visitedAt) < since) return false
      if (until && Date.parse(r.visitedAt) > until) return false
      if (!s) return true
      const hay = `${r.courseTitle} ${r.lessonTitle ?? ''}`.toLowerCase()
      return hay.includes(s)
    })
    .sort((a, b) => b.visitedAt.localeCompare(a.visitedAt))

  const total = normalized.length
  const p = Math.max(1, query.page)
  const start = (p - 1) * query.pageSize
  const items = normalized.slice(start, start + query.pageSize)

  const courseMap = new Map<string, string>()
  for (const r of all) {
    if (!courseMap.has(r.courseId)) courseMap.set(r.courseId, r.courseTitle)
  }
  const courseOptions = Array.from(courseMap.entries())
    .map(([id, title]) => ({ id, title }))
    .sort((a, b) => a.title.localeCompare(b.title))

  return { total, items, courseOptions }
}

