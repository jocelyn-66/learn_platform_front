export function formatCourseStatus(status?: string) {
  const s = String(status ?? '')
  if (s === 'PUBLISHED') return '已发布'
  if (s === 'OFFLINE') return '已下架'
  if (s === 'DRAFT') return '预览中'
  if (s === 'PENDING_REVIEW') return '待审核'
  if (s === 'REJECTED') return '已拒绝'
  if (!s) return '未知状态'
  return '未知状态'
}

