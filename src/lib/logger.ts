import type { LogAction, Role, SystemLog } from '@/types/models'
import { readJson, writeJson } from '@/lib/storage'
import { LS_SYSTEM_LOGS } from '@/mock/keys'

// 获取所有日志
function getLogs(): SystemLog[] {
  return readJson<SystemLog[]>(LS_SYSTEM_LOGS, [])
}

// 保存日志
function setLogs(logs: SystemLog[]) {
  writeJson(LS_SYSTEM_LOGS, logs.slice(-1000)) // 最多保存1000条
}

// 记录日志
export function logAction(
  userId: string,
  userName: string,
  userRole: Role,
  action: LogAction,
  targetType: string,
  targetId?: string,
  targetName?: string,
  details?: string,
  ip?: string
) {
  const logs = getLogs()
  const log: SystemLog = {
    id: `log_${Date.now()}_${Math.random().toString(16).slice(2)}`,
    userId,
    userName,
    userRole,
    action,
    targetType,
    targetId,
    targetName,
    details,
    ip,
    createdAt: new Date().toISOString(),
  }
  logs.unshift(log)
  setLogs(logs)
}

// 获取日志中文描述
export function getActionLabel(action: LogAction): string {
  const map: Record<LogAction, string> = {
    PUBLISH_COURSE: '发布课程',
    UPDATE_COURSE: '更新课程',
    PUBLISH_ASSIGNMENT: '发布作业',
    SUBMIT_ASSIGNMENT: '提交作业',
    CREATE_CHAPTER: '创建章节',
    CREATE_LESSON: '创建课时',
    PUBLISH_NOTIFICATION: '发布通知',
    VIEW_COURSE: '查看课程',
    VIEW_ASSIGNMENT: '查看作业',
    LOGIN: '登录',
    LOGOUT: '登出',
    REGISTER: '注册',
  }
  return map[action] || action
}

// 获取目标类型中文描述
export function getTargetTypeLabel(type: string): string {
  const map: Record<string, string> = {
    course: '课程',
    assignment: '作业',
    chapter: '章节',
    lesson: '课时',
    notification: '通知',
    user: '用户',
  }
  return map[type] || type
}

// 获取角色中文描述
export function getRoleLabel(role: Role): string {
  const map: Record<Role, string> = {
    Guest: '访客',
    Student: '学生',
    Teacher: '老师',
    Admin: '管理员',
  }
  return map[role] || role
}

// 可跳转的目标类型
const navigableTypes = ['course', 'assignment', 'notification']

// 判断目标类型是否可跳转
export function isNavigable(targetType: string): boolean {
  return navigableTypes.includes(targetType)
}
