import { http, HttpResponse, delay } from 'msw'
import type {
  AdminCourseResource,
  ApiResponse,
  Assignment,
  AssignmentAnswer,
  AssignmentComment,
  AssignmentStatus,
  AssignmentSubmission,
  BrowsingHistoryRecord,
  BrowsingHistorySettings,
  Chapter,
  CourseCategory,
  CourseAccess,
  CourseDetail,
  CourseSummary,
  LearningRecord,
  Lesson,
  NotificationItem,
  ResourceItem,
  ResourceOfflineRecord,
  Role,
  StudentAssignmentItem,
  StudentCourseItem,
  SystemLog,
  UserInfo,
  VerificationCode,
} from '@/types/models'
import { readJson, writeJson } from '@/lib/storage'
import { logAction } from '@/lib/logger'
import {
  LS_CATEGORIES,
  LS_HISTORY,
  LS_HISTORY_SETTINGS,
  LS_INVITE_LOGS,
  LS_INVITE_OVERRIDE,
  LS_JOINED,
  LS_LEARNING_RECORDS,
  LS_NOTIFICATIONS,
  LS_RESOURCES,
  LS_SEED_CHAPTERS,
  LS_SEED_COURSES,
  LS_SEED_LESSONS,
  LS_SEED_USERS,
  LS_USER_PASSWORDS,
  LS_ASSIGNMENTS,
  LS_ASSIGNMENT_SUBMISSIONS,
  LS_ASSIGNMENT_COMMENTS,
  LS_RESOURCE_OFFLINE_RECORDS,
  LS_VERIFICATION_CODES,
  LS_SYSTEM_LOGS,
} from '@/mock/keys'
import { inviteCodeFor } from '@/mock/seed'
import { applyHistoryQuery } from '@/utils/history'
import {
  autoGradeAssignment,
  calculateCorrectCount,
  calculateObjectiveCorrectCount,
  needsManualGrading
} from '@/lib/assignmentGrading'

function traceId() {
  return `t_${Math.random().toString(16).slice(2)}${Math.random().toString(16).slice(2)}`
}

function ok<T>(data: T): ApiResponse<T> {
  return { code: 0, message: 'ok', data, traceId: traceId() }
}

function bizError(code: number, message: string): ApiResponse<null> {
  return { code, message, data: null, traceId: traceId() }
}

function getUserFromAuth(req: Request): UserInfo | null {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return null
  const m = token.match(/^mock-token:(.+)$/)
  if (!m) return null
  const username = m[1]!
  const users = readJson<UserInfo[]>(LS_SEED_USERS, [])
  const hit = users.find((u) => u.id === `u_${username}`) ?? null
  if (hit?.disabled) return null
  return hit
}

function getUserPasswords(): Record<string, string> {
  return readJson<Record<string, string>>(LS_USER_PASSWORDS, {})
}

function setUserPasswords(next: Record<string, string>) {
  writeJson(LS_USER_PASSWORDS, next)
}

function getHistoryAll(): BrowsingHistoryRecord[] {
  return readJson<BrowsingHistoryRecord[]>(LS_HISTORY, [])
}

function setHistoryAll(next: BrowsingHistoryRecord[]) {
  writeJson(LS_HISTORY, next)
}

function getHistorySettingsMap(): Record<string, BrowsingHistorySettings> {
  return readJson<Record<string, BrowsingHistorySettings>>(LS_HISTORY_SETTINGS, {})
}

function setHistorySettingsMap(next: Record<string, BrowsingHistorySettings>) {
  writeJson(LS_HISTORY_SETTINGS, next)
}

function getCourses(): CourseSummary[] {
  return readJson<CourseSummary[]>(LS_SEED_COURSES, [])
}

function setCourses(next: CourseSummary[]) {
  writeJson(LS_SEED_COURSES, next)
}

function getCourseDetail(courseId: string): CourseDetail | null {
  return readJson<CourseDetail | null>(`lp:seed:detail:${courseId}`, null)
}

function getChapters(courseId: string): Chapter[] {
  const map = readJson<Record<string, Chapter[]>>(LS_SEED_CHAPTERS, {})
  return map[courseId] ?? []
}

function setChapters(courseId: string, chapters: Chapter[]) {
  const map = readJson<Record<string, Chapter[]>>(LS_SEED_CHAPTERS, {})
  writeJson(LS_SEED_CHAPTERS, { ...map, [courseId]: chapters })
}

function getLesson(lessonId: string): Lesson | null {
  const map = readJson<Record<string, Lesson>>(LS_SEED_LESSONS, {})
  return map[lessonId] ?? null
}

function getLessonsMap(): Record<string, Lesson> {
  return readJson<Record<string, Lesson>>(LS_SEED_LESSONS, {})
}

function setLessonsMap(next: Record<string, Lesson>) {
  writeJson(LS_SEED_LESSONS, next)
}

function getJoined(userId?: string): string[] {
  if (!userId) return []
  return readJson<string[]>(`lp:joined:${userId}`, [])
}

function setJoined(userId: string, next: string[]) {
  writeJson(`lp:joined:${userId}`, next)
}

// 获取所有加入了指定课程的学生ID列表
function getJoinedStudents(courseId: string): string[] {
  const allUsers = readJson<UserInfo[]>(LS_SEED_USERS, [])
  return allUsers
    .filter(u => u.roles.includes('Student') && getJoined(u.id).includes(courseId))
    .map(u => u.id)
}

function getNotifications(): NotificationItem[] {
  return readJson<NotificationItem[]>(LS_NOTIFICATIONS, [])
}

function setNotifications(next: NotificationItem[]) {
  writeJson(LS_NOTIFICATIONS, next)
}

// 保存单个通知
function saveNotification(notification: NotificationItem) {
  const notifications = getNotifications()
  
  // 检查是否已经存在相同类型的通知（5分钟内）
  const exists = notifications.some(n => 
    n.userId === notification.userId &&
    n.type === notification.type &&
    n.courseId === notification.courseId &&
    new Date(n.createdAt).getTime() > Date.now() - 1 * 1000
  )
  
  if (exists) {
    return // 已存在近期通知，跳过
  }
  
  notifications.unshift(notification)
  setNotifications(notifications.slice(0, 100))
}

// 获取用户的通知
function getUserNotifications(userId: string): NotificationItem[] {
  const notifications = getNotifications()
  return notifications.filter((n) => n.userId === userId)
}

// 获取课程的所有学生（从学习记录中查找）
function getCourseStudents(courseId: string): string[] {
  const records = readJson<LearningRecord[]>(LS_LEARNING_RECORDS, [])
  const studentIds = new Set<string>()
  for (const record of records) {
    if (record.courseId === courseId) {
      studentIds.add(record.userId)
    }
  }
  return Array.from(studentIds)
}

function getCategories(): CourseCategory[] {
  return readJson<CourseCategory[]>(LS_CATEGORIES, [])
}

function setCategories(next: CourseCategory[]) {
  writeJson(LS_CATEGORIES, next)
}

type InviteOverrideValue =
  | string
  | {
      code: string
      createdAt: string
      updatedAt?: string
    }

type InviteOverrideMap = Record<string, InviteOverrideValue>

type InviteLogItem = {
  id: string
  courseId: string
  courseTitle: string
  action: 'MANUAL_UPDATE' | 'RANDOM_RESET' | 'BATCH_RESET'
  oldCode: string | null
  newCode: string
  operatorId: string
  operatorName: string
  createdAt: string
}

function getInviteOverridesAny(): InviteOverrideMap {
  const raw = readJson<unknown>(LS_INVITE_OVERRIDE, {})
  if (!raw || typeof raw !== 'object') return {}
  return raw as InviteOverrideMap
}

function setInviteOverridesAny(next: InviteOverrideMap) {
  writeJson(LS_INVITE_OVERRIDE, next as any)
}

function getInviteMeta(courseId: string): { code: string; createdAt: string; updatedAt?: string } | null {
  const map = getInviteOverridesAny()
  const v = map[courseId]
  if (!v) return null
  if (typeof v === 'string') {
    return { code: v, createdAt: new Date().toISOString() }
  }
  if (typeof v === 'object' && typeof (v as any).code === 'string') {
    return v as any
  }
  return null
}

function setInviteMeta(courseId: string, next: { code: string; createdAt: string; updatedAt?: string }) {
  const map = getInviteOverridesAny()
  setInviteOverridesAny({ ...map, [courseId]: next })
}

function normalizeInviteCode(input: string) {
  return input.trim().toUpperCase()
}

function isInviteCodeValid(code: string) {
  return /^INV[0-9A-Z]{6}$/.test(code)
}

function effectiveInviteCode(courseId: string) {
  return inviteCodeFor(courseId)
}

function isInviteCodeTaken(code: string, excludeCourseId?: string) {
  const want = normalizeInviteCode(code)
  const courses = getCourses()
  for (const c of courses) {
    const detail = getCourseDetail(c.id)
    if (!detail || detail.type !== 'PRIVATE') continue
    if (excludeCourseId && c.id === excludeCourseId) continue
    if (normalizeInviteCode(effectiveInviteCode(c.id)) === want) return true
  }
  return false
}

function randomInviteCode(excludeCourseId?: string) {
  for (let i = 0; i < 40; i += 1) {
    const tail = Math.random().toString(16).slice(2).toUpperCase().slice(0, 6).padStart(6, '0')
    const code = `INV${tail}`
    if (!isInviteCodeTaken(code, excludeCourseId)) return code
  }
  const tail = Date.now().toString(16).toUpperCase().slice(-6).padStart(6, '0')
  return `INV${tail}`
}

function getInviteLogs(): InviteLogItem[] {
  return readJson<InviteLogItem[]>(LS_INVITE_LOGS, [])
}

function setInviteLogs(next: InviteLogItem[]) {
  writeJson(LS_INVITE_LOGS, next)
}

function appendInviteLog(item: Omit<InviteLogItem, 'id' | 'createdAt'>) {
  const log: InviteLogItem = {
    ...item,
    id: `il_${Math.random().toString(16).slice(2)}_${Date.now()}`,
    createdAt: new Date().toISOString(),
  }
  setInviteLogs([log, ...getInviteLogs()].slice(0, 5000))
}

function getResourcesMap(): Record<string, ResourceItem[]> {
  return readJson<Record<string, ResourceItem[]>>(LS_RESOURCES, {})
}

function setResourcesMap(next: Record<string, ResourceItem[]>) {
  writeJson(LS_RESOURCES, next)
}

function hasRole(user: UserInfo, roles: UserInfo['roles']) {
  return roles.some((r) => user.roles.includes(r))
}

function courseOwnedByTeacher(user: UserInfo, c: CourseSummary) {
  if (c.teacherName === user.name) return true
  const m = c.id.match(/^c_(\d{4})$/)
  const n = m ? Number(m[1]) : 0
  return user.id === 'u_teacher1' && n % 5 === 0
}

function canBypassPublishGate(user: UserInfo | null, courseId: string) {
  if (!user) return false
  if (hasRole(user, ['Admin'])) return true
  if (!hasRole(user, ['Teacher'])) return false
  const summary = getCourses().find((c) => c.id === courseId)
  return !!summary && courseOwnedByTeacher(user, summary)
}

function computeAccess(courseId: string, user: UserInfo | null): CourseAccess {
  const detail = getCourseDetail(courseId)
  const joined = user ? getJoined(user.id).includes(courseId) : false
  const type = detail?.type ?? 'PRIVATE'
  const authed = Boolean(user)
  const ownedByTeacher =
    !!user && hasRole(user, ['Teacher']) && !!getCourses().find((c) => c.id === courseId && courseOwnedByTeacher(user, c))
  const isAdmin = !!user && hasRole(user, ['Admin'])

  const canViewDetail = type === 'PRIVATE' ? true : authed
  const canLearn = type === 'PUBLIC' ? authed : authed && (joined || ownedByTeacher || isAdmin)
  return {
    courseId,
    canViewDetail,
    canLearn,
    joinStatus: joined || ownedByTeacher || isAdmin ? 'JOINED' : 'NOT_JOINED',
  }
}

function getAssignments(): Assignment[] {
  return readJson<Assignment[]>(LS_ASSIGNMENTS, [])
}

function setAssignments(next: Assignment[]) {
  writeJson(LS_ASSIGNMENTS, next)
}

function getQuestionCount(assignment: Assignment): number {
  return assignment.questions.length
}

function getCorrectCount(assignment: Assignment, submission?: AssignmentSubmission | null): number {
  if (!submission) return 0
  const directCount = calculateCorrectCount(assignment.questions, submission.answers)
  if (directCount > 0 || !submission.gradedAt || submission.totalScore === undefined) return directCount
  return Math.min(Math.max(Number(submission.totalScore) || 0, 0), getQuestionCount(assignment))
}

function applyObjectiveCorrectness(assignment: Assignment, answers: AssignmentAnswer[]): AssignmentAnswer[] {
  const result = autoGradeAssignment(assignment.questions, answers)
  return answers.map(answer => {
    const question = assignment.questions.find(q => q.id === answer.questionId)
    const questionResult = result.questionResults.find(qr => qr.questionId === answer.questionId)
    if (!question || needsManualGrading(question.type)) {
      return { ...answer, isCorrect: answer.isCorrect ?? null }
    }
    return { ...answer, isCorrect: questionResult?.isCorrect ?? false }
  })
}

function applyGradeResults(
  assignment: Assignment,
  answers: AssignmentAnswer[],
  results: Array<{ questionId?: string | number; isCorrect?: boolean }>
): AssignmentAnswer[] {
  const resultMap = new Map(results.map(result => [String(result.questionId), result.isCorrect === true]))
  const answerMap = new Map(answers.map(answer => [answer.questionId, answer]))

  return assignment.questions.map(question => ({
    ...(answerMap.get(question.id) ?? { questionId: question.id, answer: '' }),
    isCorrect: resultMap.get(question.id) === true
  }))
}

export const handlers = [
  http.post('/api/auth/login', async ({ request }) => {
    await delay(220)
    const body = (await request.json().catch(() => null)) as
      | { username?: string; password?: string }
      | null
    const username = body?.username?.trim()
    const password = body?.password

    const users = readJson<UserInfo[]>(LS_SEED_USERS, [])
    const user = users.find((u) => u.id === `u_${username}`)
    if (!username || !user) {
      return HttpResponse.json(bizError(40100, '账号或密码错误'), { status: 401 })
    }
    if (user.disabled) {
      return HttpResponse.json(bizError(40300, '账号已被禁用'), { status: 403 })
    }

    const pwMap = getUserPasswords()
    const expected = pwMap[user.id] ?? '123456'
    if (!password || password !== expected) {
      return HttpResponse.json(bizError(40100, '账号或密码错误'), { status: 401 })
    }

    // 记录登录日志
    logAction(
      user.id,
      user.name,
      user.roles[0],
      'LOGIN',
      'user',
      user.id,
      user.name,
      '用户登录系统'
    )

    return HttpResponse.json(ok({ token: `mock-token:${username}`, user }))
  }),

  http.post('/api/auth/logout', async () => {
    await delay(120)
    return HttpResponse.json(ok(true))
  }),

  http.get('/api/auth/me', async ({ request }) => {
    await delay(120)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }
    return HttpResponse.json(ok(user))
  }),

  // 更新当前用户信息
  http.put('/api/auth/me', async ({ request }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }

    const body = (await request.json().catch(() => null)) as { name?: string } | null
    const newName = body?.name?.trim()

    if (!newName) {
      return HttpResponse.json(bizError(40000, '昵称不能为空'), { status: 400 })
    }

    if (newName.length < 2 || newName.length > 20) {
      return HttpResponse.json(bizError(40000, '昵称长度需在2-20个字符之间'), { status: 400 })
    }

    // 更新用户信息
    const users = readJson<UserInfo[]>(LS_SEED_USERS, [])
    const idx = users.findIndex(u => u.id === user.id)
    if (idx >= 0) {
      users[idx] = { ...users[idx]!, name: newName, updatedAt: new Date().toISOString() }
      writeJson(LS_SEED_USERS, users)
    }

    // 返回更新后的用户信息
    const updatedUser = { ...user, name: newName }
    return HttpResponse.json(ok(updatedUser))
  }),

  // 修改邮箱（需要验证码验证）
  http.put('/api/auth/email', async ({ request }) => {
    await delay(300)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }

    const body = (await request.json().catch(() => null)) as
      | { email?: string; verificationCode?: string }
      | null
    const newEmail = body?.email?.trim()
    const verificationCode = body?.verificationCode?.trim()

    if (!newEmail) {
      return HttpResponse.json(bizError(40000, '邮箱不能为空'), { status: 400 })
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
      return HttpResponse.json(bizError(40000, '邮箱格式不正确'), { status: 400 })
    }
    if (!verificationCode) {
      return HttpResponse.json(bizError(40000, '验证码不能为空'), { status: 400 })
    }

    // 验证验证码
    const codes = readJson<VerificationCode[]>(LS_VERIFICATION_CODES, [])
    const codeRecord = codes.find((c) => c.email === newEmail)
    if (!codeRecord || codeRecord.code !== verificationCode) {
      return HttpResponse.json(bizError(40000, '验证码错误'), { status: 400 })
    }
    if (Date.now() > codeRecord.expiresAt) {
      return HttpResponse.json(bizError(40000, '验证码已过期'), { status: 400 })
    }

    // 检查邮箱是否已被其他用户使用
    const users = readJson<UserInfo[]>(LS_SEED_USERS, [])
    const existingUser = users.find((u) => u.email === newEmail && u.id !== user.id)
    if (existingUser) {
      return HttpResponse.json(bizError(40000, '该邮箱已被其他账号使用'), { status: 400 })
    }

    // 更新用户邮箱
    const idx = users.findIndex((u) => u.id === user.id)
    if (idx >= 0) {
      users[idx] = { ...users[idx]!, email: newEmail, updatedAt: new Date().toISOString() }
      writeJson(LS_SEED_USERS, users)
    }

    // 删除已使用的验证码
    const remainingCodes = codes.filter((c) => c.email !== newEmail)
    writeJson(LS_VERIFICATION_CODES, remainingCodes)

    // 返回更新后的用户信息
    const updatedUser = { ...user, email: newEmail }
    return HttpResponse.json(ok(updatedUser))
  }),

  // 发送验证码
  http.post('/api/auth/send-verification-code', async ({ request }) => {
    await delay(300)
    const body = (await request.json().catch(() => null)) as { email?: string } | null
    const email = body?.email?.trim()

    if (!email) {
      return HttpResponse.json(bizError(40000, '邮箱不能为空'), { status: 400 })
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return HttpResponse.json(bizError(40000, '邮箱格式不正确'), { status: 400 })
    }

    // 检查是否频繁发送（60秒内）
    const codes = readJson<VerificationCode[]>(LS_VERIFICATION_CODES, [])
    const existing = codes.find((c) => c.email === email && Date.now() - c.createdAt < 60000)
    if (existing) {
      return HttpResponse.json(bizError(42900, '发送过于频繁，请稍后再试'), { status: 429 })
    }

    // 生成6位验证码（模拟环境固定为123456）
    const code = '123456'

    // 保存验证码（有效期5分钟）
    const newCode: VerificationCode = {
      email,
      code,
      createdAt: Date.now(),
      expiresAt: Date.now() + 5 * 60 * 1000,
    }
    const filtered = codes.filter((c) => c.email !== email)
    filtered.push(newCode)
    writeJson(LS_VERIFICATION_CODES, filtered.slice(-100))

    // 模拟发送邮件（实际项目中这里调用后端邮件服务）
    console.log(`[模拟邮件] 发送验证码 ${code} 到 ${email}`)

    return HttpResponse.json(ok(true))
  }),

  // 用户注册
  http.post('/api/auth/register', async ({ request }) => {
    await delay(400)
    const body = (await request.json().catch(() => null)) as
      | { username?: string; email?: string; password?: string; verificationCode?: string; role?: Role }
      | null

    const username = body?.username?.trim()
    const email = body?.email?.trim()
    const password = body?.password
    const verificationCode = body?.verificationCode?.trim()
    const role = body?.role

    // 参数校验
    if (!username || !email || !password || !verificationCode || !role) {
      return HttpResponse.json(bizError(40000, '请填写所有必填项'), { status: 400 })
    }
    if (username.length < 3) {
      return HttpResponse.json(bizError(40000, '用户名至少3个字符'), { status: 400 })
    }
    if (password.length < 6) {
      return HttpResponse.json(bizError(40000, '密码至少6个字符'), { status: 400 })
    }
    if (!['Student', 'Teacher'].includes(role)) {
      return HttpResponse.json(bizError(40000, '无效的角色'), { status: 400 })
    }

    // 验证验证码
    const codes = readJson<VerificationCode[]>(LS_VERIFICATION_CODES, [])
    const codeRecord = codes.find((c) => c.email === email)
    if (!codeRecord || codeRecord.code !== verificationCode) {
      return HttpResponse.json(bizError(40000, '验证码错误'), { status: 400 })
    }
    if (Date.now() > codeRecord.expiresAt) {
      return HttpResponse.json(bizError(40000, '验证码已过期'), { status: 400 })
    }

    // 检查用户名是否已存在
    const users = readJson<UserInfo[]>(LS_SEED_USERS, [])
    const userId = `u_${username}`
    if (users.some((u) => u.id === userId)) {
      return HttpResponse.json(bizError(40000, '用户名已被使用'), { status: 400 })
    }

    // 检查邮箱是否已存在
    if (users.some((u) => u.email === email)) {
      return HttpResponse.json(bizError(40000, '邮箱已被注册'), { status: 400 })
    }

    // 创建新用户
    const newUser: UserInfo = {
      id: userId,
      name: username,
      email,
      roles: [role],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    users.push(newUser)
    writeJson(LS_SEED_USERS, users)

    // 保存密码
    const pwMap = getUserPasswords()
    pwMap[userId] = password
    writeJson(LS_USER_PASSWORDS, pwMap)

    // 删除已使用的验证码
    const remainingCodes = codes.filter((c) => c.email !== email)
    writeJson(LS_VERIFICATION_CODES, remainingCodes)

    // 记录注册日志
    logAction(
      newUser.id,
      newUser.name,
      role,
      'REGISTER',
      'user',
      newUser.id,
      newUser.name,
      `新用户注册，角色：${role === 'Teacher' ? '老师' : '学生'}`
    )

    return HttpResponse.json(ok(true))
  }),

  http.get('/api/notifications', async ({ request }) => {
    await delay(160)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }
    return HttpResponse.json(
      ok(
        getNotifications()
          .filter((n) => n.userId === user.id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      ),
    )
  }),

  http.post('/api/notifications/:id/read', async ({ request, params }) => {
    await delay(120)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }
    const id = String(params.id)
    const list = getNotifications()
    const next = list.map((n) => (n.id === id && n.userId === user.id ? { ...n, read: true } : n))
    setNotifications(next)
    return HttpResponse.json(ok(true))
  }),

  http.post('/api/notifications/read-all', async ({ request }) => {
    await delay(140)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }
    const next = getNotifications().map((n) => (n.userId === user.id ? { ...n, read: true } : n))
    setNotifications(next)
    return HttpResponse.json(ok(true))
  }),

  // 删除单条通知
  http.delete('/api/notifications/:id', async ({ request, params }) => {
    await delay(120)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }
    const id = String(params.id)
    const list = getNotifications()
    const notification = list.find((n) => n.id === id)
    if (!notification) {
      return HttpResponse.json(bizError(40400, '通知不存在'), { status: 404 })
    }
    if (notification.userId !== user.id) {
      return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    }
    const next = list.filter((n) => n.id !== id)
    setNotifications(next)
    return HttpResponse.json(ok(true))
  }),

  // 批量删除通知
  http.post('/api/notifications/delete-batch', async ({ request }) => {
    await delay(160)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }
    const body = (await request.json().catch(() => null)) as { ids?: string[] } | null
    const ids = body?.ids ?? []
    if (ids.length === 0) {
      return HttpResponse.json(bizError(40000, '参数错误'), { status: 400 })
    }
    const list = getNotifications()
    // 检查权限：只能删除自己的通知
    const hasUnauthorized = list.some((n) => ids.includes(n.id) && n.userId !== user.id)
    if (hasUnauthorized) {
      return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    }
    const next = list.filter((n) => !ids.includes(n.id))
    setNotifications(next)
    return HttpResponse.json(ok(true))
  }),

  // 获取课程通知（需要已加入课程）
  http.get('/api/courses/:courseId/notifications', async ({ request, params }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }

    const courseId = String(params.courseId)

    // 检查学生是否已加入该课程
    const joined = getJoined(user.id)
    if (!joined.includes(courseId)) {
      return HttpResponse.json(bizError(40301, '未加入该课程，无法查看通知'), { status: 403 })
    }

    // 获取该课程的通知（只返回当前用户的通知）
    const allNotifications = getNotifications()
    const courseNotifications = allNotifications.filter(
      (n) => n.courseId === courseId && n.userId === user.id
    )

    return HttpResponse.json(ok(courseNotifications))
  }),

  http.get('/api/teacher/students', async ({ request }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    const users = readJson<UserInfo[]>(LS_SEED_USERS, [])
    const students = users.filter((u) => hasRole(u, ['Student']))
    return HttpResponse.json(ok(students))
  }),

  http.get('/api/teacher/courses/:courseId/students', async ({ request, params }) => {
    await delay(220)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const courseId = String(params.courseId)
    const summary = getCourses().find((c) => c.id === courseId) ?? null
    if (!summary) return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    if (!courseOwnedByTeacher(user, summary)) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const users = readJson<UserInfo[]>(LS_SEED_USERS, [])
    const students = users.filter((u) => hasRole(u, ['Student']))

    const records = readJson<LearningRecord[]>(LS_LEARNING_RECORDS, [])
    const activeIds = new Set(records.filter((r) => r.courseId === courseId).map((r) => r.userId))
    const active = students.filter((u) => activeIds.has(u.id))
    return HttpResponse.json(ok(active))
  }),

  // 老师获取学生详情
  http.get('/api/teacher/students/:studentId', async ({ request, params }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const studentId = String(params.studentId)
    const users = readJson<UserInfo[]>(LS_SEED_USERS, [])
    const student = users.find((u) => u.id === studentId && hasRole(u, ['Student']))
    if (!student) return HttpResponse.json(bizError(40400, '学生不存在'), { status: 404 })

    return HttpResponse.json(ok(student))
  }),

  // 老师获取学生的学习记录（该老师的课程）
  http.get('/api/teacher/students/:studentId/learning-records', async ({ request, params }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const studentId = String(params.studentId)
    const teacherCourses = getCourses().filter((c) => c.teacherId === user.id)
    const teacherCourseIds = new Set(teacherCourses.map((c) => c.id))

    const records = readJson<LearningRecord[]>(LS_LEARNING_RECORDS, [])
    const studentRecords = records.filter(
      (r) => r.userId === studentId && teacherCourseIds.has(r.courseId)
    )

    // 聚合每个课程的学习进度
    const courseProgressMap = new Map<string, { totalLessons: number; completedLessons: number }>()
    for (const record of studentRecords) {
      const current = courseProgressMap.get(record.courseId) || { totalLessons: 0, completedLessons: 0 }
      current.totalLessons++
      if (record.progressPct >= 100) current.completedLessons++
      courseProgressMap.set(record.courseId, current)
    }

    const result = teacherCourses
      .filter((c) => courseProgressMap.has(c.id))
      .map((c) => {
        const progress = courseProgressMap.get(c.id)!
        return {
          courseId: c.id,
          courseTitle: c.title,
          totalLessons: progress.totalLessons,
          completedLessons: progress.completedLessons,
          progressPct: Math.round((progress.completedLessons / progress.totalLessons) * 100),
          lastLearnedAt: studentRecords
            .filter((r) => r.courseId === c.id)
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]?.updatedAt,
        }
      })

    return HttpResponse.json(ok(result))
  }),

  // 老师获取学生的作业完成情况（该老师的课程）
  http.get('/api/teacher/students/:studentId/assignments', async ({ request, params }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const studentId = String(params.studentId)
    const teacherCourses = getCourses().filter((c) => c.teacherId === user.id)
    const teacherCourseIds = new Set(teacherCourses.map((c) => c.id))

    const assignments = getAssignments().filter((a) => teacherCourseIds.has(a.courseId))
    const submissions = readJson<AssignmentSubmission[]>(LS_ASSIGNMENT_SUBMISSIONS, [])

    const result = assignments.map((a) => {
      const submission = submissions.find((s) => s.assignmentId === a.id && s.studentId === studentId)
      const course = teacherCourses.find((c) => c.id === a.courseId)
      return {
        assignmentId: a.id,
        title: a.title,
        courseId: a.courseId,
        courseTitle: course?.title || '未知课程',
        deadline: a.deadline,
        totalScore: a.totalScore,
        status: submission ? (submission.gradedAt ? 'GRADED' : 'SUBMITTED') : 'PENDING',
        submittedAt: submission?.submittedAt,
        score: submission?.totalScore,
        correctCount: getCorrectCount(a, submission),
        questionCount: getQuestionCount(a),
      }
    })

    return HttpResponse.json(ok(result))
  }),

  http.post('/api/teacher/notifications/send', async ({ request }) => {
    await delay(260)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const body = (await request.json().catch(() => null)) as
      | {
          courseId?: string
          recipientMode?: 'ALL' | 'COURSE' | 'CUSTOM'
          recipientUserIds?: string[]
          title?: string
          content?: string
        }
      | null

    const courseId = body?.courseId ? String(body.courseId) : ''
    const recipientMode = body?.recipientMode ?? 'COURSE'
    const title = body?.title?.trim() ?? ''
    const content = body?.content?.trim() ?? ''

    if (!courseId) return HttpResponse.json(bizError(40000, '请选择课程'), { status: 400 })
    if (!title) return HttpResponse.json(bizError(40000, '请输入通知标题'), { status: 400 })
    if (!content) return HttpResponse.json(bizError(40000, '请输入通知内容'), { status: 400 })

    const summary = getCourses().find((c) => c.id === courseId) ?? null
    if (!summary) return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    if (!courseOwnedByTeacher(user, summary)) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const users = readJson<UserInfo[]>(LS_SEED_USERS, [])
    const students = users.filter((u) => hasRole(u, ['Student']))

    let recipientIds: string[] = []
    if (recipientMode === 'ALL') {
      recipientIds = students.map((u) => u.id)
    } else if (recipientMode === 'COURSE') {
      const records = readJson<LearningRecord[]>(LS_LEARNING_RECORDS, [])
      const activeIds = new Set(records.filter((r) => r.courseId === courseId).map((r) => r.userId))
      const active = students.filter((u) => activeIds.has(u.id))
      recipientIds = (active.length ? active : students).map((u) => u.id)
    } else {
      const ids = Array.isArray(body?.recipientUserIds) ? body!.recipientUserIds.map(String) : []
      const set = new Set(ids)
      recipientIds = students.filter((u) => set.has(u.id)).map((u) => u.id)
    }

    if (!recipientIds.length) return HttpResponse.json(bizError(40000, '请选择接收学员'), { status: 400 })

    const now = new Date().toISOString()
    const list = getNotifications()
    const created = recipientIds.map((uid) => ({
      id: `tn_${uid}_${Math.random().toString(16).slice(2)}_${Date.now()}`,
      userId: uid,
      title,
      content,
      createdAt: now,
      read: false,
      courseId,
      courseTitle: summary.title,
      senderName: user.name,
    }))

    setNotifications([...created, ...list])
    return HttpResponse.json(ok({ sent: created.length }))
  }),

  // 获取老师发送的通知
  http.get('/api/teacher/notifications', async ({ request }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    // 获取所有通知中由当前老师发送的
    const allNotifications = getNotifications()
    const teacherNotifications = allNotifications.filter(
      (n) => n.senderName === user.name
    )

    // 去重：根据标题+内容+课程ID+创建时间（精确到分钟）去重
    const seen = new Set<string>()
    const uniqueNotifications = teacherNotifications.filter((n) => {
      // 使用标题+内容+课程ID+创建时间（精确到分钟）作为唯一键
      const timeKey = n.createdAt ? n.createdAt.slice(0, 16) : '' // 精确到分钟
      const key = `${n.title}|${n.content}|${n.courseId}|${timeKey}`
      if (seen.has(key)) {
        return false
      }
      seen.add(key)
      return true
    })

    // 按时间倒序
    uniqueNotifications.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())

    return HttpResponse.json(ok({
      list: uniqueNotifications,
      total: uniqueNotifications.length,
    }))
  }),

  // 撤回（删除）通知
  http.delete('/api/teacher/notifications/:notificationId', async ({ request, params }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const { notificationId } = params

    // 获取通知列表
    const allNotifications = getNotifications()

    // 找到要删除的通知
    const notificationIndex = allNotifications.findIndex(n => n.id === notificationId)
    if (notificationIndex === -1) {
      return HttpResponse.json(bizError(40400, '通知不存在'), { status: 404 })
    }

    const notification = allNotifications[notificationIndex]

    // 验证是否是该老师发送的通知
    if (notification.senderName !== user.name) {
      return HttpResponse.json(bizError(40300, '只能撤回自己发送的通知'), { status: 403 })
    }

    // 删除通知
    allNotifications.splice(notificationIndex, 1)
    setNotifications(allNotifications)

    return HttpResponse.json(ok(true))
  }),

  http.post('/api/user/change-password', async ({ request }) => {
    await delay(220)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }
    const body = (await request.json().catch(() => null)) as
      | { currentPassword?: string; newPassword?: string }
      | null
    if (!body?.currentPassword || !body?.newPassword) {
      return HttpResponse.json(bizError(40000, '参数错误'), { status: 400 })
    }
    if (body.currentPassword !== '123456') {
      return HttpResponse.json(bizError(40001, '当前密码不正确'), { status: 400 })
    }
    return HttpResponse.json(ok(true))
  }),

  http.get('/api/history/settings', async ({ request }) => {
    await delay(120)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    const map = getHistorySettingsMap()
    return HttpResponse.json(ok(map[user.id] ?? { enabled: true, retentionDays: null }))
  }),

  http.put('/api/history/settings', async ({ request }) => {
    await delay(160)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    const body = (await request.json().catch(() => null)) as
      | { enabled?: boolean; retentionDays?: number | null }
      | null
    const enabled = typeof body?.enabled === 'boolean' ? body.enabled : true
    const retentionDays = body?.retentionDays ?? null

    const allowed = retentionDays === null || [7, 30, 90].includes(retentionDays)
    if (!allowed) return HttpResponse.json(bizError(40000, '保留天数不合法'), { status: 400 })

    const map = getHistorySettingsMap()
    setHistorySettingsMap({
      ...map,
      [user.id]: { enabled, retentionDays },
    })
    return HttpResponse.json(ok(true))
  }),

  http.post('/api/history/record', async ({ request }) => {
    await delay(80)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })

    const map = getHistorySettingsMap()
    const settings = map[user.id] ?? { enabled: true, retentionDays: null }
    if (!settings.enabled) return HttpResponse.json(ok(true))

    const body = (await request.json().catch(() => null)) as
      | {
          targetType?: 'course' | 'lesson'
          courseId?: string
          courseTitle?: string
          lessonId?: string
          lessonTitle?: string
          visitedAt?: string
        }
      | null

    const targetType = body?.targetType
    const courseId = body?.courseId?.trim() ?? ''
    const courseTitle = body?.courseTitle?.trim() ?? ''
    const lessonId = body?.lessonId?.trim() ?? undefined
    const lessonTitle = body?.lessonTitle?.trim() ?? undefined
    const visitedAt = body?.visitedAt ?? new Date().toISOString()

    if (targetType !== 'course' && targetType !== 'lesson') {
      return HttpResponse.json(bizError(40000, 'targetType 不合法'), { status: 400 })
    }
    if (!courseId || !courseTitle) {
      return HttpResponse.json(bizError(40000, '课程信息缺失'), { status: 400 })
    }
    if (targetType === 'lesson' && (!lessonId || !lessonTitle)) {
      return HttpResponse.json(bizError(40000, '课时信息缺失'), { status: 400 })
    }

    const all = getHistoryAll()
    const userRecords = all.filter((r) => r.userId === user.id)
    const others = all.filter((r) => r.userId !== user.id)

    const now = Date.now()
    const pruned = settings.retentionDays
      ? userRecords.filter((r) => now - Date.parse(r.visitedAt) <= settings.retentionDays * 86400000)
      : userRecords

    const rec: BrowsingHistoryRecord = {
      id: `h_${Math.random().toString(16).slice(2)}${Math.random().toString(16).slice(2)}`,
      userId: user.id,
      targetType,
      courseId,
      courseTitle,
      lessonId,
      lessonTitle,
      visitedAt,
      createdAt: new Date().toISOString(),
    }

    const nextUser = [rec, ...pruned].slice(0, 2000)
    setHistoryAll([...others, ...nextUser])
    return HttpResponse.json(ok(true))
  }),

  http.get('/api/history', async ({ request }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })

    const url = new URL(request.url)
    const page = Math.max(1, Number(url.searchParams.get('page') ?? '1'))
    const pageSize = Math.max(1, Math.min(100, Number(url.searchParams.get('pageSize') ?? '20')))
    const targetType = (url.searchParams.get('type') ?? 'all') as any
    const courseId = url.searchParams.get('courseId') ?? 'all'
    const q = url.searchParams.get('q') ?? ''
    const since = url.searchParams.get('since')
    const until = url.searchParams.get('until')

    const all = getHistoryAll().filter((r) => r.userId === user.id)
    const { items, total, courseOptions } = applyHistoryQuery(all, {
      page,
      pageSize,
      targetType,
      courseId,
      q,
      since,
      until,
    })
    return HttpResponse.json(ok({ items, total, courseOptions }))
  }),

  http.delete('/api/history/:id', async ({ request, params }) => {
    await delay(140)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    const id = String(params.id)
    const all = getHistoryAll()
    const has = all.some((r) => r.id === id && r.userId === user.id)
    if (!has) return HttpResponse.json(bizError(40400, '记录不存在'), { status: 404 })
    setHistoryAll(all.filter((r) => r.id !== id))
    return HttpResponse.json(ok(true))
  }),

  http.post('/api/history/clear', async ({ request }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    const all = getHistoryAll()
    setHistoryAll(all.filter((r) => r.userId !== user.id))
    return HttpResponse.json(ok(true))
  }),

  http.get('/api/courses', async ({ request }) => {
    await delay(260)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }
    const url = new URL(request.url)
    const q = url.searchParams.get('q')?.trim().toLowerCase() ?? ''
    const list = getCourses().filter((c) => c.status === 'PUBLISHED')
    const filtered = q
      ? list.filter((c) => {
          return (
            c.title.toLowerCase().includes(q) ||
            c.description.toLowerCase().includes(q) ||
            c.teacherName.toLowerCase().includes(q)
          )
        })
      : list
    return HttpResponse.json(ok(filtered))
  }),

  http.get('/api/teacher/courses', async ({ request }) => {
    await delay(220)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }
    if (!hasRole(user, ['Teacher'])) {
      return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    }

    const url = new URL(request.url)
    const keyword = url.searchParams.get('keyword')?.trim().toLowerCase()
    const type = url.searchParams.get('type') as 'PUBLIC' | 'PRIVATE' | null
    const status = url.searchParams.get('status') as 'PUBLISHED' | 'OFFLINE' | 'DRAFT' | null
    const timeRange = url.searchParams.get('timeRange') as '7d' | '30d' | '90d' | null

    let list = getCourses().filter((c) => courseOwnedByTeacher(user, c))

    // 关键词筛选
    if (keyword) {
      list = list.filter((c) => c.title.toLowerCase().includes(keyword))
    }

    // 类型筛选
    if (type) {
      list = list.filter((c) => c.type === type)
    }

    // 状态筛选
    if (status) {
      list = list.filter((c) => c.status === status)
    }

    // 时间范围筛选
    if (timeRange) {
      const now = new Date()
      const days = parseInt(timeRange)
      const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000)
      list = list.filter((c) => new Date(c.updatedAt) >= cutoff)
    }

    return HttpResponse.json(ok(list))
  }),

  http.get('/api/teacher/courses/:courseId/chapters', async ({ request, params }) => {
    await delay(220)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    const courseId = String(params.courseId)
    const list = getCourses()
    const c = list.find((x) => x.id === courseId)
    if (!c) return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    if (!courseOwnedByTeacher(user, c)) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    return HttpResponse.json(ok(getChapters(courseId).sort((a, b) => a.order - b.order)))
  }),

  http.post('/api/teacher/courses/:courseId/chapters', async ({ request, params }) => {
    await delay(260)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    const courseId = String(params.courseId)
    const list = getCourses()
    const c = list.find((x) => x.id === courseId)
    if (!c) return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    if (!courseOwnedByTeacher(user, c)) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    const body = (await request.json().catch(() => null)) as { title?: string } | null
    const title = body?.title?.trim() ?? ''
    if (!title) return HttpResponse.json(bizError(40000, '章节标题必填'), { status: 400 })
    const existing = getChapters(courseId).sort((a, b) => a.order - b.order)
    const order = (existing.at(-1)?.order ?? 0) + 1
    const chapter: Chapter = {
      id: `ch_${courseId}_${Math.random().toString(16).slice(2)}`,
      courseId,
      title,
      order,
      lessons: [],
    }
    setChapters(courseId, [...existing, chapter])

    // 发送课程更新通知给加入该课程的学生
    const allUsers = readJson<UserInfo[]>(LS_SEED_USERS, [])
    const courseStudents = allUsers
      .filter(u => u.roles.includes('Student') && getJoined(u.id).includes(courseId))
      .map(u => u.id)

    for (const studentId of courseStudents) {
      const notification: NotificationItem = {
        id: `n_${Date.now()}_${Math.random().toString(16).slice(2)}`,
        title: '课程更新提醒',
        content: `课程 "${c.title}" 新增了章节 "${title}"`,
        createdAt: new Date().toISOString(),
        read: false,
        userId: studentId,
        courseId: courseId,
        courseTitle: c.title,
        type: 'COURSE',
        link: `/course/${courseId}`,
        senderName: user.name,
      }
      saveNotification(notification)
    }

    // 记录创建章节日志
    logAction(
      user.id,
      user.name,
      'Teacher',
      'CREATE_CHAPTER',
      'course',
      courseId,
      c.title,
      `创建章节：${chapter.title}`
    )

    return HttpResponse.json(ok(chapter))
  }),

  http.put('/api/teacher/courses/:courseId/chapters/reorder', async ({ request, params }) => {
    await delay(180)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    const courseId = String(params.courseId)
    const body = (await request.json().catch(() => null)) as { chapterIds?: string[] } | null
    const ids = Array.isArray(body?.chapterIds) ? body!.chapterIds : []
    const list = getCourses()
    const c = list.find((x) => x.id === courseId)
    if (!c) return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    if (!courseOwnedByTeacher(user, c)) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    const chs = getChapters(courseId)
    if (ids.length !== chs.length) return HttpResponse.json(bizError(40000, '参数错误'), { status: 400 })
    const map = new Map(chs.map((x) => [x.id, x]))
    const next = ids.map((id, i) => ({ ...map.get(id)!, order: i + 1 }))
    setChapters(courseId, next)
    return HttpResponse.json(ok(true))
  }),

  http.put('/api/teacher/chapters/:chapterId', async ({ request, params }) => {
    await delay(220)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    const chapterId = String(params.chapterId)
    const body = (await request.json().catch(() => null)) as { title?: string } | null
    const title = body?.title?.trim() ?? ''
    if (!title) return HttpResponse.json(bizError(40000, '章节标题必填'), { status: 400 })

    const courseList = getCourses()
    let hitCourseId: string | null = null
    for (const c of courseList) {
      const chs = getChapters(c.id)
      if (chs.some((x) => x.id === chapterId)) {
        hitCourseId = c.id
        break
      }
    }
    if (!hitCourseId) return HttpResponse.json(bizError(40400, '章节不存在'), { status: 404 })
    const courseSummary = courseList.find((x) => x.id === hitCourseId)!
    if (!courseOwnedByTeacher(user, courseSummary)) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const chs = getChapters(hitCourseId)
    const next = chs.map((c) => (c.id === chapterId ? { ...c, title } : c))
    setChapters(hitCourseId, next)
    const updated = next.find((x) => x.id === chapterId)!
    return HttpResponse.json(ok(updated))
  }),

  http.delete('/api/teacher/chapters/:chapterId', async ({ request, params }) => {
    await delay(220)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    const chapterId = String(params.chapterId)
    const courseList = getCourses()
    let hitCourseId: string | null = null
    for (const c of courseList) {
      const chs = getChapters(c.id)
      if (chs.some((x) => x.id === chapterId)) {
        hitCourseId = c.id
        break
      }
    }
    if (!hitCourseId) return HttpResponse.json(bizError(40400, '章节不存在'), { status: 404 })
    const courseSummary = courseList.find((x) => x.id === hitCourseId)!
    if (!courseOwnedByTeacher(user, courseSummary)) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    const chs = getChapters(hitCourseId)
    const toDelete = chs.find((x) => x.id === chapterId)!
    const remain = chs.filter((c) => c.id !== chapterId).map((c, i) => ({ ...c, order: i + 1 }))
    setChapters(hitCourseId, remain)
    const lessons = getLessonsMap()
    const nextLessons = { ...lessons }
    for (const l of toDelete.lessons) {
      delete nextLessons[l.id]
    }
    setLessonsMap(nextLessons)
    return HttpResponse.json(ok(true))
  }),

  http.post('/api/teacher/chapters/:chapterId/lessons', async ({ request, params }) => {
    await delay(260)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    const chapterId = String(params.chapterId)
    const courseList = getCourses()
    let hitCourseId: string | null = null
    for (const c of courseList) {
      const chs = getChapters(c.id)
      if (chs.some((x) => x.id === chapterId)) {
        hitCourseId = c.id
        break
      }
    }
    if (!hitCourseId) return HttpResponse.json(bizError(40400, '章节不存在'), { status: 404 })
    const courseSummary = courseList.find((x) => x.id === hitCourseId)!
    if (!courseOwnedByTeacher(user, courseSummary)) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const body = (await request.json().catch(() => null)) as
      | { title?: string; type?: 'VIDEO' | 'DOC'; durationSec?: number }
      | null
    const title = body?.title?.trim() ?? ''
    if (!title) return HttpResponse.json(bizError(40000, '课时标题必填'), { status: 400 })
    const type: Lesson['type'] = body?.type === 'DOC' ? 'DOC' : 'VIDEO'
    const durationSec = type === 'VIDEO' ? Math.max(10, Math.min(36000, Number(body?.durationSec ?? 600))) : undefined
    const lessonId = `ls_${hitCourseId}_${Math.random().toString(16).slice(2)}`
    const lesson: Lesson = {
      id: lessonId,
      courseId: hitCourseId,
      chapterId,
      title,
      type,
      durationSec,
      videoUrl: undefined, // 创建时不设置视频URL，等待绑定资源
      docMarkdown: type === 'DOC' ? '## 文档课时\n\n请在创建时上传文档内容。' : undefined,
    }
    const lessons = getLessonsMap()
    setLessonsMap({ ...lessons, [lessonId]: lesson })
    const chs = getChapters(hitCourseId)
    const nextChs = chs.map((c) => {
      if (c.id !== chapterId) return c
      return {
        ...c,
        lessons: [...c.lessons, { id: lessonId, title, type, durationSec }],
      }
    })
    setChapters(hitCourseId, nextChs)
    const detail = getCourseDetail(hitCourseId)
    if (detail) {
      writeJson(`lp:seed:detail:${hitCourseId}`, {
        ...detail,
        totalLessons: nextChs.reduce((sum, c) => sum + c.lessons.length, 0),
      })
    }

    // 发送课程更新通知给加入该课程的学生
    const allUsers = readJson<UserInfo[]>(LS_SEED_USERS, [])
    const courseStudents = allUsers
      .filter(u => u.roles.includes('Student') && getJoined(u.id).includes(hitCourseId))
      .map(u => u.id)

    const chapter = nextChs.find(c => c.id === chapterId)

    for (const studentId of courseStudents) {
      const notification: NotificationItem = {
        id: `n_${Date.now()}_${Math.random().toString(16).slice(2)}`,
        title: '课程更新提醒',
        content: `课程 "${courseSummary.title}" 新增了课时 "${title}"${chapter ? `（章节：${chapter.title}）` : ''}`,
        createdAt: new Date().toISOString(),
        read: false,
        userId: studentId,
        courseId: hitCourseId,
        courseTitle: courseSummary.title,
        type: 'COURSE',
        link: `/course/${hitCourseId}`,
        senderName: user.name,
      }
      saveNotification(notification)
    }

    // 记录创建课时日志
    logAction(
      user.id,
      user.name,
      'Teacher',
      'CREATE_LESSON',
      'course',
      hitCourseId,
      courseSummary.title,
      `在章节《${chapter?.title || '未知章节'}》中创建${type === 'VIDEO' ? '视频' : '文档'}课时：${lesson.title}`
    )

    return HttpResponse.json(ok(lesson))
  }),

  http.put('/api/teacher/lessons/:lessonId', async ({ request, params }) => {
    await delay(240)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    const lessonId = String(params.lessonId)
    const lessons = getLessonsMap()
    const cur = lessons[lessonId]
    if (!cur) return HttpResponse.json(bizError(40400, '课时不存在'), { status: 404 })
    const courseSummary = getCourses().find((c) => c.id === cur.courseId)
    if (!courseSummary) return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    if (!courseOwnedByTeacher(user, courseSummary)) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    const body = (await request.json().catch(() => null)) as
      | { title?: string; type?: 'VIDEO' | 'DOC'; durationSec?: number }
      | null
    const title = body?.title?.trim() ?? ''
    if (!title) return HttpResponse.json(bizError(40000, '课时标题必填'), { status: 400 })
    const type: Lesson['type'] = body?.type === 'DOC' ? 'DOC' : 'VIDEO'
    const durationSec = type === 'VIDEO' ? Math.max(10, Math.min(36000, Number(body?.durationSec ?? 600))) : undefined
    const next: Lesson = {
      ...cur,
      title,
      type,
      durationSec,
      videoUrl: type === 'VIDEO' ? cur.videoUrl ?? 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4' : undefined,
      docMarkdown: type === 'DOC' ? cur.docMarkdown ?? '## 文档课时\n\n请在资源管理中上传并绑定文档内容。' : undefined,
    }
    setLessonsMap({ ...lessons, [lessonId]: next })
    const chs = getChapters(cur.courseId)
    const nextChs = chs.map((c) => {
      if (c.id !== cur.chapterId) return c
      return {
        ...c,
        lessons: c.lessons.map((l) => (l.id === lessonId ? { ...l, title, type, durationSec } : l)),
      }
    })
    setChapters(cur.courseId, nextChs)
    return HttpResponse.json(ok(next))
  }),

  http.delete('/api/teacher/lessons/:lessonId', async ({ request, params }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    const lessonId = String(params.lessonId)
    const lessons = getLessonsMap()
    const cur = lessons[lessonId]
    if (!cur) return HttpResponse.json(bizError(40400, '课时不存在'), { status: 404 })
    const courseSummary = getCourses().find((c) => c.id === cur.courseId)
    if (!courseSummary) return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    if (!courseOwnedByTeacher(user, courseSummary)) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    const nextLessons = { ...lessons }
    delete nextLessons[lessonId]
    setLessonsMap(nextLessons)
    const chs = getChapters(cur.courseId)
    const nextChs = chs.map((c) => {
      if (c.id !== cur.chapterId) return c
      return { ...c, lessons: c.lessons.filter((l) => l.id !== lessonId) }
    })
    setChapters(cur.courseId, nextChs)
    const detail = getCourseDetail(cur.courseId)
    if (detail) {
      writeJson(`lp:seed:detail:${cur.courseId}`, {
        ...detail,
        totalLessons: nextChs.reduce((sum, c) => sum + c.lessons.length, 0),
      })
    }
    return HttpResponse.json(ok(true))
  }),

  http.put('/api/teacher/chapters/:chapterId/lessons/reorder', async ({ request, params }) => {
    await delay(180)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    const chapterId = String(params.chapterId)
    const body = (await request.json().catch(() => null)) as { lessonIds?: string[] } | null
    const ids = Array.isArray(body?.lessonIds) ? body!.lessonIds : []
    const courseList = getCourses()
    let hitCourseId: string | null = null
    for (const c of courseList) {
      const chs = getChapters(c.id)
      if (chs.some((x) => x.id === chapterId)) {
        hitCourseId = c.id
        break
      }
    }
    if (!hitCourseId) return HttpResponse.json(bizError(40400, '章节不存在'), { status: 404 })
    const courseSummary = courseList.find((x) => x.id === hitCourseId)!
    if (!courseOwnedByTeacher(user, courseSummary)) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    const chs = getChapters(hitCourseId)
    const ch = chs.find((x) => x.id === chapterId)!
    if (ids.length !== ch.lessons.length) return HttpResponse.json(bizError(40000, '参数错误'), { status: 400 })
    const map = new Map(ch.lessons.map((l) => [l.id, l]))
    const nextLessons = ids.map((id) => map.get(id)!).filter(Boolean)
    const nextChs = chs.map((c) => (c.id === chapterId ? { ...c, lessons: nextLessons } : c))
    setChapters(hitCourseId, nextChs)
    return HttpResponse.json(ok(true))
  }),

  http.get('/api/teacher/courses/:courseId/resources', async ({ request, params }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    const courseId = String(params.courseId)
    const courseSummary = getCourses().find((c) => c.id === courseId)
    if (!courseSummary) return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    if (!courseOwnedByTeacher(user, courseSummary)) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    const map = getResourcesMap()
    return HttpResponse.json(ok((map[courseId] ?? []).sort((a, b) => b.createdAt.localeCompare(a.createdAt))))
  }),

  http.post('/api/teacher/courses/:courseId/resources/upload', async ({ request, params }) => {
    await delay(320)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    const courseId = String(params.courseId)
    const courseSummary = getCourses().find((c) => c.id === courseId)
    if (!courseSummary) return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    if (!courseOwnedByTeacher(user, courseSummary)) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    const body = (await request.json().catch(() => null)) as
      | { type?: 'VIDEO' | 'DOC'; name?: string; docMarkdown?: string; docSubType?: import('@/types/models').DocSubType }
      | null
    const name = body?.name?.trim() ?? ''
    if (!name) return HttpResponse.json(bizError(40000, '资源名称必填'), { status: 400 })
    const type = body?.type === 'DOC' ? 'DOC' : 'VIDEO'
    if (type === 'DOC' && !String(body?.docMarkdown ?? '').trim()) {
      return HttpResponse.json(bizError(40000, '文档内容不能为空'), { status: 400 })
    }
    const item: ResourceItem = {
      id: `r_${courseId}_${Math.random().toString(16).slice(2)}`,
      courseId,
      type,
      name,
      createdAt: new Date().toISOString(),
      videoUrl:
        type === 'VIDEO'
          ? 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4'
          : undefined,
      docMarkdown: type === 'DOC' ? String(body?.docMarkdown ?? '') : undefined,
      docSubType: type === 'DOC' ? (body?.docSubType ?? 'OTHER') : undefined,
    }
    const map = getResourcesMap()
    const list = map[courseId] ?? []
    setResourcesMap({ ...map, [courseId]: [item, ...list] })
    return HttpResponse.json(ok(item))
  }),

  http.post('/api/teacher/courses/:courseId/resources/upload-file', async ({ request, params }) => {
    await delay(420)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    const courseId = String(params.courseId)
    const courseSummary = getCourses().find((c) => c.id === courseId)
    if (!courseSummary) return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    if (!courseOwnedByTeacher(user, courseSummary)) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const form = await request.formData().catch(() => null)
    if (!form) return HttpResponse.json(bizError(40000, '参数错误'), { status: 400 })
    const file = form.get('file')
    if (!(file instanceof File)) {
      return HttpResponse.json(bizError(40000, '缺少文件'), { status: 400 })
    }
    const name = String(form.get('name') ?? file.name).trim()
    if (!name) return HttpResponse.json(bizError(40000, '资源名称必填'), { status: 400 })

    const type = String(form.get('type') ?? 'VIDEO') as 'VIDEO' | 'DOC'
    const fileExt = String(form.get('fileExt') ?? '').toLowerCase()
    const docSubType = String(form.get('docSubType') ?? 'OTHER') as import('@/types/models').DocSubType

    // 视频文件处理
    if (type === 'VIDEO') {
      const maxBytes = 200 * 1024 * 1024
      if (file.size > maxBytes) {
        return HttpResponse.json(bizError(40000, '视频文件过大（最大 200MB）'), { status: 400 })
      }

      const mime = String(file.type || '').toLowerCase()
      const fileName = String(file.name || '').toLowerCase()
      const okType =
        mime.startsWith('video/') ||
        fileName.endsWith('.mp4') ||
        fileName.endsWith('.webm') ||
        fileName.endsWith('.ogg')
      if (!okType) {
        return HttpResponse.json(bizError(40000, '不支持的视频格式，请上传 mp4/webm/ogg'), { status: 400 })
      }

      // Mock 环境使用不同的测试视频
      const testVideos = [
        'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
        'https://www.w3schools.com/html/mov_bbb.mp4',
        'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
        'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
        'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
      ]
      const videoUrl = testVideos[Math.floor(Math.random() * testVideos.length)]

      const item: ResourceItem = {
        id: `r_${courseId}_${Math.random().toString(16).slice(2)}`,
        courseId,
        type: 'VIDEO',
        name,
        size: file.size,
        createdAt: new Date().toISOString(),
        videoUrl,
      }
      const map = getResourcesMap()
      const list = map[courseId] ?? []
      setResourcesMap({ ...map, [courseId]: [item, ...list] })
      return HttpResponse.json(ok(item))
    }

    // 文档文件处理
    if (type === 'DOC') {
      const maxBytes = 50 * 1024 * 1024
      if (file.size > maxBytes) {
        return HttpResponse.json(bizError(40000, '文档文件过大（最大 50MB）'), { status: 400 })
      }

      // 生成模拟的文件 URL
      const mockFileUrl = `https://example.com/files/${courseId}/${Math.random().toString(16).slice(2)}.${fileExt || 'bin'}`

      const item: ResourceItem = {
        id: `r_${courseId}_${Math.random().toString(16).slice(2)}`,
        courseId,
        type: 'DOC',
        name,
        size: file.size,
        createdAt: new Date().toISOString(),
        docSubType,
        fileExt,
        fileUrl: mockFileUrl,
      }
      const map = getResourcesMap()
      const list = map[courseId] ?? []
      setResourcesMap({ ...map, [courseId]: [item, ...list] })
      return HttpResponse.json(ok(item))
    }

    return HttpResponse.json(bizError(40000, '不支持的资源类型'), { status: 400 })
  }),

  http.delete('/api/teacher/resources/:resourceId', async ({ request, params }) => {
    await delay(220)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    const resourceId = String(params.resourceId)
    const map = getResourcesMap()
    let hitCourseId: string | null = null
    for (const [cid, arr] of Object.entries(map)) {
      if (arr.some((r) => r.id === resourceId)) {
        hitCourseId = cid
        break
      }
    }
    if (!hitCourseId) return HttpResponse.json(bizError(40400, '资源不存在'), { status: 404 })
    const courseSummary = getCourses().find((c) => c.id === hitCourseId)
    if (!courseSummary) return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    if (!courseOwnedByTeacher(user, courseSummary)) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    const next = (map[hitCourseId] ?? []).filter((r) => r.id !== resourceId)
    setResourcesMap({ ...map, [hitCourseId]: next })
    return HttpResponse.json(ok(true))
  }),

  http.post('/api/teacher/lessons/:lessonId/attach-resource', async ({ request, params }) => {
    await delay(260)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    const lessonId = String(params.lessonId)
    const lessons = getLessonsMap()
    const cur = lessons[lessonId]
    if (!cur) return HttpResponse.json(bizError(40400, '课时不存在'), { status: 404 })
    const courseSummary = getCourses().find((c) => c.id === cur.courseId)
    if (!courseSummary) return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    if (!courseOwnedByTeacher(user, courseSummary)) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    const body = (await request.json().catch(() => null)) as { resourceId?: string } | null
    const resourceId = body?.resourceId ? String(body.resourceId) : ''
    if (!resourceId) return HttpResponse.json(bizError(40000, '参数错误'), { status: 400 })
    const map = getResourcesMap()
    const res = (map[cur.courseId] ?? []).find((r) => r.id === resourceId)
    if (!res) return HttpResponse.json(bizError(40400, '资源不存在'), { status: 404 })

    const next: Lesson = {
      ...cur,
      resourceId,
      type: res.type,
      durationSec: res.type === 'VIDEO' ? cur.durationSec ?? 600 : undefined,
      videoUrl: res.type === 'VIDEO' ? res.videoUrl : undefined,
      docMarkdown: res.type === 'DOC' ? res.docMarkdown : undefined,
    }
    setLessonsMap({ ...lessons, [lessonId]: next })
    const chs = getChapters(cur.courseId)
    const nextChs = chs.map((c) => {
      if (c.id !== cur.chapterId) return c
      return {
        ...c,
        lessons: c.lessons.map((l) =>
          l.id === lessonId
            ? {
                ...l,
                type: res.type,
                resourceId,
                durationSec: res.type === 'VIDEO' ? next.durationSec : undefined,
                videoUrl: res.type === 'VIDEO' ? res.videoUrl : undefined,
                docMarkdown: res.type === 'DOC' ? res.docMarkdown : undefined,
              }
            : l,
        ),
      }
    })
    setChapters(cur.courseId, nextChs)
    return HttpResponse.json(ok(true))
  }),

  http.post('/api/teacher/courses', async ({ request }) => {
    await delay(260)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }
    if (!hasRole(user, ['Teacher'])) {
      return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    }
    const body = (await request.json().catch(() => null)) as
      | { title?: string; description?: string; type?: 'PUBLIC' | 'PRIVATE' }
      | null
    const title = body?.title?.trim() ?? ''
    if (!title) {
      return HttpResponse.json(bizError(40000, '课程标题必填'), { status: 400 })
    }
    const courseId = `c_t_${Math.random().toString(16).slice(2)}`
    const now = new Date().toISOString()
    const type = body?.type === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC'
    const summary: CourseSummary = {
      id: courseId,
      title,
      coverUrl: `https://picsum.photos/seed/${courseId}/640/360`,
      description: body?.description?.trim() ?? '',
      type,
      status: 'DRAFT',
      tags: [],
      teacherId: user.id,
      teacherName: user.name,
      updatedAt: now,
    }
    const detail: CourseDetail = {
      ...summary,
      about: '课程介绍（Mock）。',
      totalLessons: 0,
    }
    setCourses([summary, ...getCourses()])
    writeJson(`lp:seed:detail:${courseId}`, detail)
    setChapters(courseId, [])
    return HttpResponse.json(ok({ courseId }))
  }),

  http.get('/api/teacher/courses/:courseId', async ({ request, params }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }
    if (!hasRole(user, ['Teacher'])) {
      return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    }
    const courseId = String(params.courseId)
    const list = getCourses()
    const course = list.find((c) => c.id === courseId)
    if (!course) {
      return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    }
    if (!courseOwnedByTeacher(user, course)) {
      return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    }
    const detail = getCourseDetail(courseId)
    return HttpResponse.json(ok(detail || course))
  }),

  http.put('/api/teacher/courses/:courseId', async ({ request, params }) => {
    await delay(240)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }
    if (!hasRole(user, ['Teacher'])) {
      return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    }
    const courseId = String(params.courseId)
    const body = (await request.json().catch(() => null)) as
      | { title?: string; description?: string; type?: 'PUBLIC' | 'PRIVATE' }
      | null
    const list = getCourses()
    const idx = list.findIndex((c) => c.id === courseId)
    if (idx < 0) {
      return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    }
    const cur = list[idx]!
    if (!courseOwnedByTeacher(user, cur)) {
      return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    }
    const next: CourseSummary = {
      ...cur,
      title: body?.title?.trim() || cur.title,
      description: body?.description?.trim() ?? cur.description,
      type: body?.type === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC',
      updatedAt: new Date().toISOString(),
    }
    const updated = [...list]
    updated[idx] = next
    setCourses(updated)
    const detail = getCourseDetail(courseId)
    if (detail) {
      writeJson(`lp:seed:detail:${courseId}`, { ...detail, ...next })
    }
    return HttpResponse.json(ok(true))
  }),

  http.post('/api/teacher/courses/:courseId/publish', async ({ request, params }) => {
    await delay(180)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }
    if (!hasRole(user, ['Teacher'])) {
      return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    }
    const courseId = String(params.courseId)
    const list = getCourses()
    const idx = list.findIndex((c) => c.id === courseId)
    if (idx < 0) {
      return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    }
    const cur = list[idx]!
    if (!courseOwnedByTeacher(user, cur)) {
      return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    }
    const next = { ...cur, status: 'PUBLISHED' as const, updatedAt: new Date().toISOString() }
    const updated = [...list]
    updated[idx] = next
    setCourses(updated)
    const detail = getCourseDetail(courseId)
    if (detail) writeJson(`lp:seed:detail:${courseId}`, { ...detail, ...next })
    return HttpResponse.json(ok(true))
  }),

  http.post('/api/teacher/courses/:courseId/offline', async ({ request, params }) => {
    await delay(180)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }
    if (!hasRole(user, ['Teacher'])) {
      return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    }
    const courseId = String(params.courseId)
    const list = getCourses()
    const idx = list.findIndex((c) => c.id === courseId)
    if (idx < 0) {
      return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    }
    const cur = list[idx]!
    if (!courseOwnedByTeacher(user, cur)) {
      return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    }
    const next = { ...cur, status: 'OFFLINE' as const, updatedAt: new Date().toISOString() }
    const updated = [...list]
    updated[idx] = next
    setCourses(updated)
    const detail = getCourseDetail(courseId)
    if (detail) writeJson(`lp:seed:detail:${courseId}`, { ...detail, ...next })
    return HttpResponse.json(ok(true))
  }),

  http.get('/api/teacher/courses/:courseId/invite', async ({ request, params }) => {
    await delay(160)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }
    if (!hasRole(user, ['Teacher'])) {
      return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    }
    const courseId = String(params.courseId)
    const detail = getCourseDetail(courseId)
    if (!detail) {
      return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    }
    const summary = getCourses().find((c) => c.id === courseId) ?? null
    if (!summary || !courseOwnedByTeacher(user, summary)) {
      return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    }
    if (detail.type !== 'PRIVATE') {
      return HttpResponse.json(bizError(40000, '仅私有课支持邀请码'), { status: 400 })
    }
    const meta = getInviteMeta(courseId)
    const joinedStudents = getJoinedStudents(courseId)
    return HttpResponse.json(
      ok({
        inviteCode: inviteCodeFor(courseId),
        createdAt: meta?.createdAt ?? detail.updatedAt,
        used: joinedStudents.length > 0,
      }),
    )
  }),

  http.put('/api/teacher/courses/:courseId/invite', async ({ request, params }) => {
    await delay(220)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const courseId = String(params.courseId)
    const detail = getCourseDetail(courseId)
    if (!detail) return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    const summary = getCourses().find((c) => c.id === courseId) ?? null
    if (!summary || !courseOwnedByTeacher(user, summary)) {
      return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    }
    if (detail.type !== 'PRIVATE') {
      return HttpResponse.json(bizError(40000, '仅私有课支持邀请码'), { status: 400 })
    }

    const body = (await request.json().catch(() => null)) as { inviteCode?: string } | null
    const nextCode = normalizeInviteCode(body?.inviteCode ?? '')
    if (!nextCode || !isInviteCodeValid(nextCode)) {
      return HttpResponse.json(bizError(40000, '邀请码格式错误（例如：INV12ABCD）'), { status: 400 })
    }
    if (isInviteCodeTaken(nextCode, courseId)) {
      return HttpResponse.json(bizError(40000, '邀请码已被其他课程占用'), { status: 400 })
    }

    const old = effectiveInviteCode(courseId)
    const curMeta = getInviteMeta(courseId)
    const createdAt = curMeta?.createdAt ?? new Date().toISOString()
    setInviteMeta(courseId, { code: nextCode, createdAt, updatedAt: new Date().toISOString() })
    appendInviteLog({
      action: 'MANUAL_UPDATE',
      courseId,
      courseTitle: detail.title,
      oldCode: old ?? null,
      newCode: nextCode,
      operatorId: user.id,
      operatorName: user.name,
    })
    return HttpResponse.json(ok(true))
  }),

  http.post('/api/teacher/courses/:courseId/invite/reset', async ({ request, params }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }
    if (!hasRole(user, ['Teacher'])) {
      return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    }
    const courseId = String(params.courseId)
    const detail = getCourseDetail(courseId)
    if (!detail) {
      return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    }
    const summary = getCourses().find((c) => c.id === courseId) ?? null
    if (!summary || !courseOwnedByTeacher(user, summary)) {
      return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    }
    if (detail.type !== 'PRIVATE') {
      return HttpResponse.json(bizError(40000, '仅私有课支持邀请码'), { status: 400 })
    }
    const old = effectiveInviteCode(courseId)
    const nextCode = randomInviteCode(courseId)
    const curMeta = getInviteMeta(courseId)
    const createdAt = curMeta?.createdAt ?? new Date().toISOString()
    setInviteMeta(courseId, { code: nextCode, createdAt, updatedAt: new Date().toISOString() })
    appendInviteLog({
      action: 'RANDOM_RESET',
      courseId,
      courseTitle: detail.title,
      oldCode: old ?? null,
      newCode: nextCode,
      operatorId: user.id,
      operatorName: user.name,
    })
    return HttpResponse.json(ok({ inviteCode: nextCode }))
  }),

  http.get('/api/teacher/invites', async ({ request }) => {
    await delay(220)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const list = getCourses().filter((c) => c.type === 'PRIVATE' && courseOwnedByTeacher(user, c))
    const data = list
      .map((c) => {
        const meta = getInviteMeta(c.id)
        const joinedStudents = getJoinedStudents(c.id)
        return {
          courseId: c.id,
          courseTitle: c.title,
          inviteCode: inviteCodeFor(c.id),
          createdAt: meta?.createdAt ?? c.updatedAt,
          updatedAt: meta?.updatedAt ?? c.updatedAt,
          used: joinedStudents.length > 0,
        }
      })
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
    return HttpResponse.json(ok(data))
  }),

  http.post('/api/teacher/invites/batch-reset', async ({ request }) => {
    await delay(260)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const body = (await request.json().catch(() => null)) as { courseIds?: string[] } | null
    const ids = Array.isArray(body?.courseIds) ? body!.courseIds.map(String) : []
    if (!ids.length) return HttpResponse.json(bizError(40000, '请选择要刷新的课程'), { status: 400 })

    const owned = getCourses().filter((c) => c.type === 'PRIVATE' && ids.includes(c.id) && courseOwnedByTeacher(user, c))
    if (!owned.length) return HttpResponse.json(bizError(40000, '无可操作课程'), { status: 400 })

    const now = new Date().toISOString()
    for (const c of owned) {
      const old = effectiveInviteCode(c.id)
      const nextCode = randomInviteCode(c.id)
      const curMeta = getInviteMeta(c.id)
      const createdAt = curMeta?.createdAt ?? now
      setInviteMeta(c.id, { code: nextCode, createdAt, updatedAt: now })
      appendInviteLog({
        action: 'BATCH_RESET',
        courseId: c.id,
        courseTitle: c.title,
        oldCode: old ?? null,
        newCode: nextCode,
        operatorId: user.id,
        operatorName: user.name,
      })
    }
    return HttpResponse.json(ok({ updated: owned.length }))
  }),

  http.get('/api/teacher/invites/logs', async ({ request }) => {
    await delay(160)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    return HttpResponse.json(ok(getInviteLogs().filter((x) => x.operatorId === user.id)))
  }),

  http.get('/api/admin/users', async ({ request }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }
    if (!hasRole(user, ['Admin'])) {
      return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    }
    return HttpResponse.json(ok(readJson<UserInfo[]>(LS_SEED_USERS, [])))
  }),

  http.post('/api/admin/users', async ({ request }) => {
    await delay(220)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Admin'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const body = (await request.json().catch(() => null)) as
      | { username?: string; name?: string; roles?: UserInfo['roles']; password?: string }
      | null
    const username = (body?.username?.trim() ?? '').toLowerCase()
    const name = body?.name?.trim() ?? ''
    const roles = Array.isArray(body?.roles) ? body!.roles : []
    const password = body?.password ?? '123456'

    if (!username || !/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
      return HttpResponse.json(bizError(40000, '用户名格式错误（3-20 位字母/数字/下划线）'), { status: 400 })
    }
    if (!name) return HttpResponse.json(bizError(40000, '姓名必填'), { status: 400 })
    if (!roles.length) return HttpResponse.json(bizError(40000, '请至少选择一个角色'), { status: 400 })
    if (!password || String(password).length < 6) {
      return HttpResponse.json(bizError(40000, '初始密码至少 6 位'), { status: 400 })
    }

    const id = `u_${username}`
    const users = readJson<UserInfo[]>(LS_SEED_USERS, [])
    if (users.some((u) => u.id === id)) {
      return HttpResponse.json(bizError(40000, '用户名已存在'), { status: 400 })
    }

    const now = new Date().toISOString()
    const nextUser: UserInfo = {
      id,
      username,
      name,
      roles,
      disabled: false,
      createdAt: now,
      updatedAt: now,
    }

    writeJson(LS_SEED_USERS, [nextUser, ...users])
    const pwMap = getUserPasswords()
    setUserPasswords({ ...pwMap, [id]: String(password) })

    return HttpResponse.json(ok(nextUser))
  }),

  http.put('/api/admin/users/:userId', async ({ request, params }) => {
    await delay(220)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Admin'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const userId = String(params.userId)
    const body = (await request.json().catch(() => null)) as
      | { name?: string; roles?: UserInfo['roles'] }
      | null
    const name = body?.name?.trim() ?? ''
    const roles = Array.isArray(body?.roles) ? body!.roles : []
    if (!name) return HttpResponse.json(bizError(40000, '姓名必填'), { status: 400 })
    if (!roles.length) return HttpResponse.json(bizError(40000, '请至少选择一个角色'), { status: 400 })

    const users = readJson<UserInfo[]>(LS_SEED_USERS, [])
    const idx = users.findIndex((u) => u.id === userId)
    if (idx < 0) return HttpResponse.json(bizError(40400, '用户不存在'), { status: 404 })
    const cur = users[idx]!
    const next: UserInfo = { ...cur, name, roles, updatedAt: new Date().toISOString() }
    const updated = [...users]
    updated[idx] = next
    writeJson(LS_SEED_USERS, updated)
    return HttpResponse.json(ok(next))
  }),

  http.post('/api/admin/users/:userId/disable', async ({ request, params }) => {
    await delay(180)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Admin'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const userId = String(params.userId)
    if (userId === user.id) return HttpResponse.json(bizError(40000, '不能禁用当前登录用户'), { status: 400 })
    const users = readJson<UserInfo[]>(LS_SEED_USERS, [])
    const idx = users.findIndex((u) => u.id === userId)
    if (idx < 0) return HttpResponse.json(bizError(40400, '用户不存在'), { status: 404 })
    const cur = users[idx]!
    const next: UserInfo = { ...cur, disabled: true, updatedAt: new Date().toISOString() }
    const updated = [...users]
    updated[idx] = next
    writeJson(LS_SEED_USERS, updated)
    return HttpResponse.json(ok(true))
  }),

  http.post('/api/admin/users/:userId/enable', async ({ request, params }) => {
    await delay(180)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Admin'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const userId = String(params.userId)
    const users = readJson<UserInfo[]>(LS_SEED_USERS, [])
    const idx = users.findIndex((u) => u.id === userId)
    if (idx < 0) return HttpResponse.json(bizError(40400, '用户不存在'), { status: 404 })
    const cur = users[idx]!
    const next: UserInfo = { ...cur, disabled: false, updatedAt: new Date().toISOString() }
    const updated = [...users]
    updated[idx] = next
    writeJson(LS_SEED_USERS, updated)
    return HttpResponse.json(ok(true))
  }),

  http.post('/api/admin/users/:userId/reset-password', async ({ request, params }) => {
    await delay(220)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Admin'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const userId = String(params.userId)
    const users = readJson<UserInfo[]>(LS_SEED_USERS, [])
    const hit = users.find((u) => u.id === userId)
    if (!hit) return HttpResponse.json(bizError(40400, '用户不存在'), { status: 404 })

    const newPassword = '123456'
    const pwMap = getUserPasswords()
    setUserPasswords({ ...pwMap, [userId]: newPassword })
    return HttpResponse.json(ok({ newPassword }))
  }),

  http.delete('/api/admin/users/:userId', async ({ request, params }) => {
    await delay(220)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Admin'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const userId = String(params.userId)
    if (userId === user.id) return HttpResponse.json(bizError(40000, '不能删除当前登录用户'), { status: 400 })

    const users = readJson<UserInfo[]>(LS_SEED_USERS, [])
    if (!users.some((u) => u.id === userId)) {
      return HttpResponse.json(bizError(40400, '用户不存在'), { status: 404 })
    }
    writeJson(
      LS_SEED_USERS,
      users.filter((u) => u.id !== userId),
    )
    const pwMap = getUserPasswords()
    const nextPw = { ...pwMap }
    delete nextPw[userId]
    setUserPasswords(nextPw)
    return HttpResponse.json(ok(true))
  }),

  // 管理员 - 获取系统日志
  http.get('/api/admin/logs', async ({ request }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }
    if (!hasRole(user, ['Admin'])) {
      return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    }

    const url = new URL(request.url)
    const keyword = url.searchParams.get('keyword')?.trim().toLowerCase()
    const role = url.searchParams.get('role') as Role | null
    const action = url.searchParams.get('action')
    const startDate = url.searchParams.get('startDate')
    const endDate = url.searchParams.get('endDate')
    const page = parseInt(url.searchParams.get('page') || '1')
    const pageSize = parseInt(url.searchParams.get('pageSize') || '20')

    let logs = readJson<SystemLog[]>(LS_SYSTEM_LOGS, [])

    // 关键词筛选
    if (keyword) {
      logs = logs.filter(
        (log) =>
          log.userName.toLowerCase().includes(keyword) ||
          log.targetName?.toLowerCase().includes(keyword) ||
          log.details?.toLowerCase().includes(keyword),
      )
    }

    // 角色筛选
    if (role) {
      logs = logs.filter((log) => log.userRole === role)
    }

    // 操作类型筛选
    if (action) {
      logs = logs.filter((log) => log.action === action)
    }

    // 时间范围筛选
    if (startDate) {
      logs = logs.filter((log) => log.createdAt >= startDate)
    }
    if (endDate) {
      logs = logs.filter((log) => log.createdAt <= endDate + 'T23:59:59')
    }

    // 分页
    const total = logs.length
    const start = (page - 1) * pageSize
    const end = start + pageSize
    const list = logs.slice(start, end)

    return HttpResponse.json(
      ok({
        list,
        total,
        page,
        pageSize,
      }),
    )
  }),

  http.get('/api/admin/courses', async ({ request }) => {
    await delay(220)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }
    if (!hasRole(user, ['Admin'])) {
      return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    }
    return HttpResponse.json(ok(getCourses()))
  }),

  http.post('/api/admin/courses/:courseId/publish', async ({ request, params }) => {
    await delay(160)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }
    if (!hasRole(user, ['Admin'])) {
      return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    }
    const courseId = String(params.courseId)
    const list = getCourses()
    const idx = list.findIndex((c) => c.id === courseId)
    if (idx < 0) {
      return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    }
    const cur = list[idx]!
    const next = { ...cur, status: 'PUBLISHED' as const, updatedAt: new Date().toISOString() }
    const updated = [...list]
    updated[idx] = next
    setCourses(updated)
    const detail = getCourseDetail(courseId)
    if (detail) writeJson(`lp:seed:detail:${courseId}`, { ...detail, ...next })
    return HttpResponse.json(ok(true))
  }),

  http.post('/api/admin/courses/:courseId/offline', async ({ request, params }) => {
    await delay(160)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }
    if (!hasRole(user, ['Admin'])) {
      return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    }
    const courseId = String(params.courseId)
    const list = getCourses()
    const idx = list.findIndex((c) => c.id === courseId)
    if (idx < 0) {
      return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    }
    const cur = list[idx]!
    const next = { ...cur, status: 'OFFLINE' as const, updatedAt: new Date().toISOString() }
    const updated = [...list]
    updated[idx] = next
    setCourses(updated)
    const detail = getCourseDetail(courseId)
    if (detail) writeJson(`lp:seed:detail:${courseId}`, { ...detail, ...next })
    return HttpResponse.json(ok(true))
  }),

  http.get('/api/admin/categories', async ({ request }) => {
    await delay(180)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }
    if (!hasRole(user, ['Admin'])) {
      return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    }
    return HttpResponse.json(ok(getCategories()))
  }),

  http.post('/api/admin/categories', async ({ request }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }
    if (!hasRole(user, ['Admin'])) {
      return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    }
    const body = (await request.json().catch(() => null)) as { name?: string } | null
    const name = body?.name?.trim() ?? ''
    if (!name) {
      return HttpResponse.json(bizError(40000, '类目名称必填'), { status: 400 })
    }
    const next = [{ id: `cat_${Math.random().toString(16).slice(2)}`, name }, ...getCategories()]
    setCategories(next)
    return HttpResponse.json(ok(true))
  }),

  http.get('/api/courses/:courseId', async ({ request, params }) => {
    await delay(220)
    const user = getUserFromAuth(request)
    const courseId = String(params.courseId)
    const detail = getCourseDetail(courseId)
    if (!detail) {
      return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    }

    if (detail.status !== 'PUBLISHED' && !canBypassPublishGate(user, courseId)) {
      return HttpResponse.json(bizError(40400, '课程未发布或已下架'), { status: 404 })
    }

    if (detail.type === 'PUBLIC' && !user) {
      return HttpResponse.json(bizError(40100, '公开课需登录访问'), { status: 401 })
    }
    return HttpResponse.json(ok(detail))
  }),

  http.get('/api/courses/:courseId/access', async ({ request, params }) => {
    await delay(180)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }
    const courseId = String(params.courseId)
    const detail = getCourseDetail(courseId)
    if (!detail) {
      return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    }
    if (detail.status !== 'PUBLISHED' && !canBypassPublishGate(user, courseId)) {
      return HttpResponse.json(bizError(40400, '课程未发布或已下架'), { status: 404 })
    }
    return HttpResponse.json(ok(computeAccess(courseId, user)))
  }),

  http.post('/api/courses/:courseId/join-with-invite', async ({ request, params }) => {
    await delay(240)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }
    const courseId = String(params.courseId)
    const detail = getCourseDetail(courseId)
    if (!detail) {
      return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    }
    if (detail.status !== 'PUBLISHED' && !canBypassPublishGate(user, courseId)) {
      return HttpResponse.json(bizError(40400, '课程未发布或已下架'), { status: 404 })
    }
    if (detail.type !== 'PRIVATE') {
      return HttpResponse.json(bizError(40000, '仅私有课支持邀请码加入'), { status: 400 })
    }

    const body = (await request.json().catch(() => null)) as { inviteCode?: string } | null
    const inviteCode = (body?.inviteCode?.trim() ?? '').toUpperCase()
    if (inviteCode !== inviteCodeFor(courseId)) {
      return HttpResponse.json(bizError(40301, '邀请码错误或已失效'), { status: 403 })
    }

    const joined = getJoined(user.id)
    if (!joined.includes(courseId)) {
      setJoined(user.id, [...joined, courseId])
    }
    return HttpResponse.json(ok(computeAccess(courseId, user)))
  }),

  // 学生加入公开课程
  http.post('/api/courses/:courseId/join', async ({ request, params }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }
    if (!hasRole(user, ['Student'])) {
      return HttpResponse.json(bizError(40300, '仅学生可加入课程'), { status: 403 })
    }

    const courseId = String(params.courseId)
    const detail = getCourseDetail(courseId)
    if (!detail) {
      return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    }
    if (detail.status !== 'PUBLISHED') {
      return HttpResponse.json(bizError(40400, '课程未发布或已下架'), { status: 404 })
    }
    if (detail.type !== 'PUBLIC') {
      return HttpResponse.json(bizError(40000, '仅公开课程可直接加入'), { status: 400 })
    }

    // 检查是否已加入
    const joined = getJoined(user.id)
    if (joined.includes(courseId)) {
      return HttpResponse.json(ok({ courseId, joinStatus: 'JOINED' }))
    }

    // 加入课程
    const updated = [...joined, courseId]
    setJoined(user.id, updated)

    return HttpResponse.json(ok({ courseId, joinStatus: 'JOINED' }))
  }),

  http.get('/api/courses/:courseId/chapters', async ({ request, params }) => {
    await delay(220)
    const user = getUserFromAuth(request)
    const courseId = String(params.courseId)
    const detail = getCourseDetail(courseId)
    if (!detail) {
      return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    }
    if (detail.status !== 'PUBLISHED' && !canBypassPublishGate(user, courseId)) {
      return HttpResponse.json(bizError(40400, '课程未发布或已下架'), { status: 404 })
    }
    if (detail.type === 'PUBLIC' && !user) {
      return HttpResponse.json(bizError(40100, '公开课需登录访问'), { status: 401 })
    }
    return HttpResponse.json(ok(getChapters(courseId)))
  }),

  // 学生端获取课程资源列表（公开接口）
  http.get('/api/courses/:courseId/resources', async ({ request, params }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    const courseId = String(params.courseId)
    const detail = getCourseDetail(courseId)
    if (!detail) {
      return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    }
    if (detail.status !== 'PUBLISHED' && !canBypassPublishGate(user, courseId)) {
      return HttpResponse.json(bizError(40400, '课程未发布或已下架'), { status: 404 })
    }
    if (detail.type === 'PUBLIC' && !user) {
      return HttpResponse.json(bizError(40100, '公开课需登录访问'), { status: 401 })
    }
    const map = getResourcesMap()
    return HttpResponse.json(ok((map[courseId] ?? []).sort((a, b) => b.createdAt.localeCompare(a.createdAt))))
  }),

  http.get('/api/lessons/:lessonId', async ({ request, params }) => {
    await delay(260)
    const user = getUserFromAuth(request)
    const lessonId = String(params.lessonId)
    const lesson = getLesson(lessonId)
    if (!lesson) {
      return HttpResponse.json(bizError(40400, '课时不存在'), { status: 404 })
    }
    const detail = getCourseDetail(lesson.courseId)
    if (!detail) {
      return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    }

    if (detail.status !== 'PUBLISHED' && !canBypassPublishGate(user, lesson.courseId)) {
      return HttpResponse.json(bizError(40400, '课程未发布或已下架'), { status: 404 })
    }

    if (detail.type === 'PUBLIC' && !user) {
      return HttpResponse.json(bizError(40100, '公开课需登录访问'), { status: 401 })
    }
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }

    if (detail.type === 'PRIVATE') {
      const joined = getJoined(user.id).includes(lesson.courseId)
      const courseSummary = getCourses().find((c) => c.id === lesson.courseId) ?? null
      const ownedByTeacher =
        !!courseSummary && hasRole(user, ['Teacher']) && courseOwnedByTeacher(user, courseSummary)
      const isAdmin = hasRole(user, ['Admin'])

      if (!joined && !ownedByTeacher && !isAdmin) {
        return HttpResponse.json(bizError(40301, '未加入私有课程'), { status: 403 })
      }
    }

    return HttpResponse.json(ok(lesson))
  }),

  http.post('/api/learning/progress', async ({ request }) => {
    await delay(180)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }

    const body = (await request.json().catch(() => null)) as
      | { courseId?: string; lessonId?: string; progressPct?: number }
      | null
    const courseId = body?.courseId ? String(body.courseId) : ''
    const lessonId = body?.lessonId ? String(body.lessonId) : ''
    const progressPct = typeof body?.progressPct === 'number' ? body.progressPct : 0
    if (!courseId || !lessonId) {
      return HttpResponse.json(bizError(40000, '参数错误'), { status: 400 })
    }

    const detail = getCourseDetail(courseId)
    if (!detail) {
      return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })
    }
    if (detail.status !== 'PUBLISHED' && !canBypassPublishGate(user, courseId)) {
      return HttpResponse.json(bizError(40400, '课程未发布或已下架'), { status: 404 })
    }
    if (detail.type === 'PRIVATE') {
      const joined = getJoined(user.id).includes(courseId)
      const courseSummary = getCourses().find((c) => c.id === courseId) ?? null
      const ownedByTeacher =
        !!courseSummary && hasRole(user, ['Teacher']) && courseOwnedByTeacher(user, courseSummary)
      const isAdmin = hasRole(user, ['Admin'])
      if (!joined && !ownedByTeacher && !isAdmin) {
        return HttpResponse.json(bizError(40301, '未加入私有课程'), { status: 403 })
      }
    }

    const list = readJson<LearningRecord[]>(LS_LEARNING_RECORDS, [])
    const existingIdx = list.findIndex(
      (r) => r.userId === user.id && r.courseId === courseId && r.lessonId === lessonId,
    )
    const next: LearningRecord = {
      id: existingIdx >= 0 ? list[existingIdx]!.id : `lr_${Math.random().toString(16).slice(2)}`,
      userId: user.id,
      courseId,
      lessonId,
      progressPct: Math.max(0, Math.min(100, Math.round(progressPct))),
      updatedAt: new Date().toISOString(),
    }
    const updated = [...list]
    if (existingIdx >= 0) updated[existingIdx] = next
    else updated.unshift(next)
    writeJson(LS_LEARNING_RECORDS, updated)

    return HttpResponse.json(ok(next))
  }),

  // 获取学习记录
  http.get('/api/learning/records', async ({ request }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) {
      return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    }

    const url = new URL(request.url)
    const courseId = url.searchParams.get('courseId')

    const list = readJson<LearningRecord[]>(LS_LEARNING_RECORDS, [])
    const filtered = list.filter(
      (r) => r.userId === user.id && (!courseId || r.courseId === courseId),
    )

    return HttpResponse.json(ok(filtered))
  }),

  http.get('/api/teacher/assignments', async ({ request }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const url = new URL(request.url)
    const keyword = url.searchParams.get('keyword')?.trim().toLowerCase()
    const courseId = url.searchParams.get('courseId')
    const status = url.searchParams.get('status')

    let list = getAssignments().filter(a => {
      const c = getCourses().find(c => c.id === a.courseId)
      return c && courseOwnedByTeacher(user, c)
    })

    // 关键词搜索（作业标题或课程名称）
    if (keyword) {
      list = list.filter(a => {
        const course = getCourses().find(c => c.id === a.courseId)
        const matchTitle = a.title.toLowerCase().includes(keyword)
        const matchCourse = course?.title.toLowerCase().includes(keyword)
        return matchTitle || matchCourse
      })
    }

    if (courseId) list = list.filter(a => a.courseId === courseId)
    if (status) list = list.filter(a => a.status === status)

    return HttpResponse.json(ok(list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))))
  }),

  // 老师端 - 获取作业提交列表
  http.get('/api/teacher/assignments/:id/submissions', async ({ request, params }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const assignment = getAssignments().find(a => a.id === params.id)
    if (!assignment) return HttpResponse.json(bizError(40400, '作业不存在'), { status: 404 })

    const course = getCourses().find(c => c.id === assignment.courseId)
    if (!course || !courseOwnedByTeacher(user, course)) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const allUsers = readJson<UserInfo[]>(LS_SEED_USERS, [])

    // 获取所有提交
    const submissions = readJson<AssignmentSubmission[]>(LS_ASSIGNMENT_SUBMISSIONS, [])
      .filter(s => s.assignmentId === params.id)

    // 从加入列表中获取课程学生
    const courseStudentIds = new Set<string>()

    // 添加已加入课程的学生
    allUsers
      .filter(u => u.roles.includes('Student') && getJoined(u.id).includes(course.id))
      .forEach(u => courseStudentIds.add(u.id))

    // 添加已提交作业的学生（可能未加入但有提交记录）
    submissions.forEach(s => courseStudentIds.add(s.studentId))

    // 构建学生提交视图
    const result = Array.from(courseStudentIds).map(studentId => {
      const student = allUsers.find(u => u.id === studentId)
      const submission = submissions.find(s => s.studentId === studentId)
      return {
        studentId: studentId,
        studentName: student?.name || '未知学生',
        submittedAt: submission?.submittedAt,
        answers: submission?.answers ?? [],
        autoScore: submission?.totalScore,
        totalScore: submission?.totalScore,
        correctCount: getCorrectCount(assignment, submission),
        questionCount: getQuestionCount(assignment),
        feedback: submission?.feedback,
        gradedAt: submission?.gradedAt,
        status: submission ? (submission.gradedAt ? 'GRADED' : 'SUBMITTED') : 'NOT_SUBMITTED'
      }
    })

    return HttpResponse.json(ok(result))
  }),

  // 老师端 - 提交批改结果
  http.post('/api/teacher/assignments/:assignmentId/submissions/:studentId/grade', async ({ request, params }) => {
    await delay(300)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const assignmentId = String(params.assignmentId)
    const studentId = String(params.studentId)

    const body = (await request.json().catch(() => null)) as
      | { results?: Array<{ questionId?: string | number; isCorrect?: boolean }>; feedback?: string }
      | null
    if (!body?.results?.length) return HttpResponse.json(bizError(40000, '参数错误'), { status: 400 })

    const assignment = getAssignments().find(a => a.id === assignmentId)
    if (!assignment) return HttpResponse.json(bizError(40400, '作业不存在'), { status: 404 })

    const course = getCourses().find(c => c.id === assignment.courseId)
    if (!course || !courseOwnedByTeacher(user, course)) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const submissions = readJson<AssignmentSubmission[]>(LS_ASSIGNMENT_SUBMISSIONS, [])
    const idx = submissions.findIndex(s => s.assignmentId === assignmentId && s.studentId === studentId)

    const gradedAnswers = applyGradeResults(assignment, idx >= 0 ? submissions[idx]!.answers : [], body.results)
    const correctCount = calculateCorrectCount(assignment.questions, gradedAnswers)

    // 如果提交记录不存在，创建一个新的（兼容旧数据）
    if (idx < 0) {
      const newSubmission: AssignmentSubmission = {
        id: `sub_${Date.now()}_${Math.random().toString(16).slice(2)}`,
        assignmentId,
        studentId,
        answers: gradedAnswers,
        totalScore: correctCount,
        correctCount,
        questionCount: getQuestionCount(assignment),
        feedback: body.feedback,
        submittedAt: new Date().toISOString(),
        gradedAt: new Date().toISOString()
      }
      submissions.push(newSubmission)
      writeJson(LS_ASSIGNMENT_SUBMISSIONS, submissions)
      return HttpResponse.json(ok(true))
    }

    const submission = submissions[idx]
    submissions[idx] = {
      ...submission,
      answers: gradedAnswers,
      totalScore: correctCount,
      correctCount,
      questionCount: getQuestionCount(assignment),
      feedback: body.feedback,
      gradedAt: new Date().toISOString()
    }
    writeJson(LS_ASSIGNMENT_SUBMISSIONS, submissions)

    return HttpResponse.json(ok(true))
  }),

  // 老师端 - 批量自动批改
  http.post('/api/teacher/assignments/:id/auto-grade', async ({ request, params }) => {
    await delay(500)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const assignment = getAssignments().find(a => a.id === params.id)
    if (!assignment) return HttpResponse.json(bizError(40400, '作业不存在'), { status: 404 })

    const course = getCourses().find(c => c.id === assignment.courseId)
    if (!course || !courseOwnedByTeacher(user, course)) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const submissions = readJson<AssignmentSubmission[]>(LS_ASSIGNMENT_SUBMISSIONS, [])
    let gradedCount = 0
    let checkedCount = 0

    for (let i = 0; i < submissions.length; i++) {
      const submission = submissions[i]
      if (submission.assignmentId !== params.id) continue
      if (submission.gradedAt) continue // 已批改的跳过

      const answers = applyObjectiveCorrectness(assignment, submission.answers)
      const hasManualQuestions = assignment.questions.some(q => needsManualGrading(q.type))
      const correctCount = calculateCorrectCount(assignment.questions, answers)
      checkedCount++

      submissions[i] = {
        ...submission,
        answers,
        totalScore: hasManualQuestions ? submission.totalScore : correctCount,
        correctCount,
        questionCount: getQuestionCount(assignment),
        gradedAt: hasManualQuestions ? submission.gradedAt : new Date().toISOString()
      }
      if (!hasManualQuestions) gradedCount++
    }

    writeJson(LS_ASSIGNMENT_SUBMISSIONS, submissions)

    return HttpResponse.json(ok({ checkedCount, gradedCount }))
  }),

  http.post('/api/teacher/assignments', async ({ request }) => {
    await delay(300)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const body = (await request.json().catch(() => null)) as Partial<Assignment> | null
    if (!body?.courseId || !body.title) return HttpResponse.json(bizError(40000, '参数错误'), { status: 400 })

    const course = getCourses().find(c => c.id === body.courseId)
    if (!course || !courseOwnedByTeacher(user, course)) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const now = new Date().toISOString()
    const newAssignment: Assignment = {
      id: `as_${Math.random().toString(16).slice(2)}`,
      courseId: body.courseId,
      title: body.title,
      description: body.description,
      deadline: body.deadline,
      totalScore: body.questions?.length ?? 0,
      status: 'DRAFT',
      createdAt: now,
      updatedAt: now,
      questions: body.questions?.map((q, i) => ({ ...q, id: `aq_${Math.random().toString(16).slice(2)}`, assignmentId: '', score: 1, order: i + 1 })) ?? [],
      assignedTo: body.assignedTo ?? 'ALL'
    }
    newAssignment.questions.forEach(q => q.assignmentId = newAssignment.id)

    setAssignments([newAssignment, ...getAssignments()])
    return HttpResponse.json(ok(newAssignment))
  }),

  http.get('/api/teacher/assignments/:id', async ({ request, params }) => {
    await delay(150)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const assignment = getAssignments().find(a => a.id === params.id)
    if (!assignment) return HttpResponse.json(bizError(40400, '作业不存在'), { status: 404 })

    const course = getCourses().find(c => c.id === assignment.courseId)
    if (!course || !courseOwnedByTeacher(user, course)) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    return HttpResponse.json(ok(assignment))
  }),

  http.put('/api/teacher/assignments/:id', async ({ request, params }) => {
    await delay(300)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const assignments = getAssignments()
    const idx = assignments.findIndex(a => a.id === params.id)
    if (idx < 0) return HttpResponse.json(bizError(40400, '作业不存在'), { status: 404 })

    const cur = assignments[idx]
    const course = getCourses().find(c => c.id === cur.courseId)
    if (!course || !courseOwnedByTeacher(user, course)) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const body = (await request.json().catch(() => null)) as Partial<Assignment> | null
    if (!body) return HttpResponse.json(bizError(40000, '参数错误'), { status: 400 })

    const next = { ...cur, ...body, updatedAt: new Date().toISOString() }
    if (body.questions) {
      next.questions = body.questions.map((q, i) => ({ ...q, id: q.id || `aq_${Math.random().toString(16).slice(2)}`, assignmentId: cur.id, score: 1, order: i + 1 }))
      next.totalScore = next.questions.length
    }

    assignments[idx] = next
    setAssignments(assignments)
    return HttpResponse.json(ok(next))
  }),

  http.delete('/api/teacher/assignments/:id', async ({ request, params }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const assignments = getAssignments()
    const idx = assignments.findIndex(a => a.id === params.id)
    if (idx < 0) return HttpResponse.json(bizError(40400, '作业不存在'), { status: 404 })

    const cur = assignments[idx]
    const course = getCourses().find(c => c.id === cur.courseId)
    if (!course || !courseOwnedByTeacher(user, course)) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    assignments.splice(idx, 1)
    setAssignments(assignments)
    return HttpResponse.json(ok(true))
  }),
  
  http.post('/api/teacher/assignments/:id/publish', async ({ request, params }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Teacher'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const assignments = getAssignments()
    const idx = assignments.findIndex(a => a.id === params.id)
    if (idx < 0) return HttpResponse.json(bizError(40400, '作业不存在'), { status: 404 })

    const cur = assignments[idx]
    const course = getCourses().find(c => c.id === cur.courseId)
    if (!course || !courseOwnedByTeacher(user, course)) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const body = (await request.json().catch(() => null)) as { scheduledAt?: string } | null

    const next = {
      ...cur,
      status: (body?.scheduledAt ? 'SCHEDULED' : 'PUBLISHED') as AssignmentStatus,
      scheduledPublishAt: body?.scheduledAt,
      updatedAt: new Date().toISOString()
    }
    assignments[idx] = next
    setAssignments(assignments)

    // 发布作业时，给课程的所有学生发送通知
    if (!body?.scheduledAt) {
      const studentIds = getCourseStudents(cur.courseId)
      const notifications = getNotifications()

      for (const studentId of studentIds) {
        notifications.unshift({
          id: `notif_${Math.random().toString(16).slice(2)}`,
          title: '新作业发布',
          content: `课程《${course.title}》发布了新作业《${cur.title}》${cur.deadline ? `，截止时间：${new Date(cur.deadline).toLocaleString()}` : ''}`,
          createdAt: new Date().toISOString(),
          read: false,
          userId: studentId,
          courseId: cur.courseId,
          courseTitle: course.title,
          senderName: user.name,
          type: 'ASSIGNMENT',
          link: `/student/assignments/${cur.id}`,
        })
      }

      setNotifications(notifications)
    }

    // 记录发布作业日志
    logAction(
      user.id,
      user.name,
      'Teacher',
      'PUBLISH_ASSIGNMENT',
      'course',
      cur.courseId,
      course.title,
      `发布作业《${cur.title}》${body?.scheduledAt ? '（定时发布）' : ''}`
    )

    return HttpResponse.json(ok(true))
  }),

  // 学生端 - 我的课程列表
  http.get('/api/student/courses', async ({ request }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })

    const url = new URL(request.url)
    const keyword = url.searchParams.get('keyword') || ''
    const sortBy = url.searchParams.get('sortBy') || 'lastLearnedAt'
    const sortOrder = url.searchParams.get('sortOrder') || 'desc'
    const page = parseInt(url.searchParams.get('page') || '1', 10)
    const pageSize = parseInt(url.searchParams.get('pageSize') || '12', 10)

    // 获取学生加入的课程列表（从 LS_JOINED 读取）
    const joinedCourseIds = getJoined(user.id)

    // 获取当前用户的学习记录（用于计算进度）
    const records = readJson<LearningRecord[]>(LS_LEARNING_RECORDS, [])
      .filter(r => r.userId === user.id)

    // 按课程ID分组，计算每门课程的进度和最近学习时间
    const courseMap = new Map<string, { progressList: number[]; lastLearnedAt: string }>()
    
    for (const record of records) {
      const existing = courseMap.get(record.courseId)
      if (existing) {
        existing.progressList.push(record.progressPct)
        if (record.updatedAt > existing.lastLearnedAt) {
          existing.lastLearnedAt = record.updatedAt
        }
      } else {
        courseMap.set(record.courseId, {
          progressList: [record.progressPct],
          lastLearnedAt: record.updatedAt
        })
      }
    }

    // 获取课程信息
    const courses = getCourses()
    let list: StudentCourseItem[] = []

    // 遍历学生加入的课程
    for (const courseId of joinedCourseIds) {
      const course = courses.find(c => c.id === courseId)
      if (!course || course.status !== 'PUBLISHED') continue

      // 获取课程实际总课时数
      const chapters = getChapters(courseId)
      const totalLessons = chapters.reduce((sum, ch) => sum + ch.lessons.length, 0)

      // 获取该课程的学习记录
      const courseData = courseMap.get(courseId)

      // 计算已完成课时数（进度>=100视为完成）
      const completedLessons = courseData ? courseData.progressList.filter(p => p >= 100).length : 0

      // 重新计算进度百分比
      const progressPct = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0

      list.push({
        courseId: course.id,
        courseTitle: course.title,
        coverUrl: course.coverUrl,
        teacherName: course.teacherName,
        type: course.type,
        progressPct,
        completedLessons,
        totalLessons,
        lastLearnedAt: courseData ? courseData.lastLearnedAt : course.updatedAt,
        courseCreatedAt: course.updatedAt // 使用 updatedAt 作为创建时间参考
      })
    }

    // 搜索筛选
    if (keyword) {
      const lowerKeyword = keyword.toLowerCase()
      list = list.filter(item => 
        item.courseTitle.toLowerCase().includes(lowerKeyword) ||
        item.teacherName.toLowerCase().includes(lowerKeyword)
      )
    }

    // 排序
    list.sort((a, b) => {
      let comparison = 0
      if (sortBy === 'lastLearnedAt') {
        comparison = a.lastLearnedAt.localeCompare(b.lastLearnedAt)
      } else if (sortBy === 'courseCreatedAt') {
        comparison = a.courseCreatedAt.localeCompare(b.courseCreatedAt)
      }
      return sortOrder === 'asc' ? comparison : -comparison
    })

    const total = list.length
    const start = (page - 1) * pageSize
    const end = start + pageSize
    const paginatedList = list.slice(start, end)

    return HttpResponse.json(ok({
      list: paginatedList,
      total,
      page,
      pageSize
    }))
  }),

  // 学生端 - 我的作业列表
  http.get('/api/student/assignments', async ({ request }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })

    const url = new URL(request.url)
    const keyword = url.searchParams.get('keyword') || ''
    const sortBy = url.searchParams.get('sortBy') || 'createdAt'
    const sortOrder = url.searchParams.get('sortOrder') || 'desc'
    const statusFilter = url.searchParams.get('status') || ''
    const page = parseInt(url.searchParams.get('page') || '1', 10)
    const pageSize = parseInt(url.searchParams.get('pageSize') || '12', 10)
    const courseId = url.searchParams.get('courseId')

    // 如果指定了 courseId，检查学生是否已加入该课程
    if (courseId) {
      const joined = getJoined(user.id)
      if (!joined.includes(courseId)) {
        return HttpResponse.json(bizError(40301, '未加入该课程，无法查看作业'), { status: 403 })
      }
    }

    const assignments = getAssignments().filter(a => a.status === 'PUBLISHED')
    const submissions = readJson<AssignmentSubmission[]>(LS_ASSIGNMENT_SUBMISSIONS, [])
      .filter(s => s.studentId === user.id)

    const courses = getCourses()
    const now = new Date().toISOString()

    let list: StudentAssignmentItem[] = []

    for (const assignment of assignments) {
      // 如果指定了 courseId，只返回该课程的作业
      if (courseId && assignment.courseId !== courseId) {
        continue
      }

      // 检查是否分配给学生（当指定了 courseId 时，显示该课程的所有作业）
      if (!courseId) {
        const assignedTo = assignment.assignedTo || 'ALL'
        if (assignedTo !== 'ALL' && !assignedTo.includes(user.id)) {
          continue
        }
      }

      const course = courses.find(c => c.id === assignment.courseId)
      if (!course) continue

      const submission = submissions.find(s => s.assignmentId === assignment.id)

      // 确定状态
      let status: StudentAssignmentItem['status'] = 'PENDING'
      if (submission) {
        status = submission.gradedAt ? 'GRADED' : 'SUBMITTED'
      } else if (assignment.deadline && assignment.deadline < now) {
        status = 'OVERDUE'
      }

      list.push({
        assignmentId: assignment.id,
        courseId: assignment.courseId,
        courseTitle: course.title,
        title: assignment.title,
        description: assignment.description,
        deadline: assignment.deadline,
        totalScore: assignment.totalScore,
        status,
        submittedAt: submission?.submittedAt,
        score: submission?.totalScore,
        correctCount: getCorrectCount(assignment, submission),
        questionCount: getQuestionCount(assignment),
        createdAt: assignment.createdAt,
      })
    }

    // 状态筛选
    if (statusFilter) {
      list = list.filter(item => item.status === statusFilter)
    }

    // 搜索
    if (keyword) {
      const lowerKeyword = keyword.toLowerCase()
      list = list.filter(item =>
        item.title.toLowerCase().includes(lowerKeyword) ||
        item.courseTitle.toLowerCase().includes(lowerKeyword)
      )
    }

    // 排序
    list.sort((a, b) => {
      let comparison = 0
      if (sortBy === 'createdAt') {
        comparison = a.createdAt.localeCompare(b.createdAt)
      } else if (sortBy === 'deadline') {
        // 没有截止时间的排最后
        if (!a.deadline && !b.deadline) comparison = 0
        else if (!a.deadline) comparison = 1
        else if (!b.deadline) comparison = -1
        else comparison = a.deadline.localeCompare(b.deadline)
      }
      return sortOrder === 'asc' ? comparison : -comparison
    })

    const total = list.length
    const start = (page - 1) * pageSize
    const end = start + pageSize
    const paginatedList = list.slice(start, end)

    return HttpResponse.json(ok({
      list: paginatedList,
      total,
      page,
      pageSize,
    }))
  }),

  // 学生端 - 获取作业详情
  http.get('/api/student/assignments/:id', async ({ request, params }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })

    const assignment = getAssignments().find(a => a.id === params.id)
    if (!assignment) return HttpResponse.json(bizError(40400, '作业不存在'), { status: 404 })

    // 检查是否分配给学生
    const assignedTo1 = assignment.assignedTo || 'ALL'
    if (assignedTo1 !== 'ALL' && !assignedTo1.includes(user.id)) {
      return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    }

    const submissions = readJson<AssignmentSubmission[]>(LS_ASSIGNMENT_SUBMISSIONS, [])
    const submission = submissions.find(s => s.assignmentId === assignment.id && s.studentId === user.id)
    const submissionWithCounts = submission
      ? {
          ...submission,
          correctCount: getCorrectCount(assignment, submission),
          questionCount: getQuestionCount(assignment)
        }
      : null

    return HttpResponse.json(ok({
      assignment,
      submission: submissionWithCounts,
    }))
  }),

  // 学生端 - 提交作业
  http.post('/api/student/assignments/:id/submit', async ({ request, params }) => {
    await delay(300)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })

    const assignment = getAssignments().find(a => a.id === params.id)
    if (!assignment) return HttpResponse.json(bizError(40400, '作业不存在'), { status: 404 })

    // 检查是否分配给学生
    const assignedTo2 = assignment.assignedTo || 'ALL'
    if (assignedTo2 !== 'ALL' && !assignedTo2.includes(user.id)) {
      return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })
    }

    const body = (await request.json().catch(() => null)) as { answers?: AssignmentAnswer[] } | null
    if (!body?.answers) return HttpResponse.json(bizError(40000, '参数错误'), { status: 400 })

    const submissions = readJson<AssignmentSubmission[]>(LS_ASSIGNMENT_SUBMISSIONS, [])

    // 检查是否已提交
    const existingIdx = submissions.findIndex(s => s.assignmentId === assignment.id && s.studentId === user.id)

    const now = new Date().toISOString()
    const newSubmission: AssignmentSubmission = {
      id: existingIdx >= 0 ? submissions[existingIdx]!.id : `sub_${Math.random().toString(16).slice(2)}`,
      assignmentId: assignment.id,
      studentId: user.id,
      answers: applyObjectiveCorrectness(assignment, body.answers),
      correctCount: 0,
      questionCount: getQuestionCount(assignment),
      submittedAt: now,
    }

    if (existingIdx >= 0) {
      submissions[existingIdx] = newSubmission
    } else {
      submissions.push(newSubmission)
    }

    writeJson(LS_ASSIGNMENT_SUBMISSIONS, submissions)

    // 获取课程信息
    const course = getCourses().find(c => c.id === assignment.courseId)

    // 记录提交作业日志
    logAction(
      user.id,
      user.name,
      'Student',
      'SUBMIT_ASSIGNMENT',
      'course',
      assignment.courseId,
      course?.title || '未知课程',
      `提交作业《${assignment.title}》`
    )

    return HttpResponse.json(ok(newSubmission))
  }),

  // 学生端 - 获取作业讨论（返回树形结构）
  http.get('/api/student/assignments/:id/comments', async ({ request, params }) => {
    await delay(150)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })

    const assignment = getAssignments().find(a => a.id === params.id)
    if (!assignment) return HttpResponse.json(bizError(40400, '作业不存在'), { status: 404 })

    const allComments = readJson<AssignmentComment[]>(LS_ASSIGNMENT_COMMENTS, [])
      .filter(c => c.assignmentId === params.id)

    // 构建树形结构
    const rootComments = allComments.filter(c => !c.parentId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())

    const commentTree = rootComments.map(root => {
      // 找到所有回复（包括嵌套回复）
      const getAllReplies = (parentId: string): AssignmentComment[] => {
        const directReplies = allComments.filter(c => c.parentId === parentId)
          .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
        
        const allNested: AssignmentComment[] = []
        for (const reply of directReplies) {
          allNested.push(reply)
          allNested.push(...getAllReplies(reply.id))
        }
        return allNested
      }

      const replies = getAllReplies(root.id)

      return {
        ...root,
        replies,
        replyCount: replies.length,
      }
    })

    return HttpResponse.json(ok(commentTree))
  }),

  // 学生端 - 发表评论
  http.post('/api/student/assignments/:id/comments', async ({ request, params }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })

    const assignment = getAssignments().find(a => a.id === params.id)
    if (!assignment) return HttpResponse.json(bizError(40400, '作业不存在'), { status: 404 })

    const body = (await request.json().catch(() => null)) as { content?: string; parentId?: string } | null
    if (!body?.content?.trim()) return HttpResponse.json(bizError(40000, '评论内容不能为空'), { status: 400 })

    const comments = readJson<AssignmentComment[]>(LS_ASSIGNMENT_COMMENTS, [])

    const newComment: AssignmentComment = {
      id: `cmt_${Math.random().toString(16).slice(2)}`,
      assignmentId: params.id as string,
      userId: user.id,
      userName: user.name,
      userRole: user.roles[0] || 'Student',
      content: body.content.trim(),
      createdAt: new Date().toISOString(),
      parentId: body.parentId,
    }

    comments.push(newComment)
    writeJson(LS_ASSIGNMENT_COMMENTS, comments)

    // 如果是回复，发送通知给被回复的用户
    if (body.parentId) {
      const parentComment = comments.find((c) => c.id === body.parentId)
      if (parentComment && parentComment.userId !== user.id) {
        const notification: NotificationItem = {
          id: `n_${Date.now()}_${Math.random().toString(16).slice(2)}`,
          title: '收到新的回复',
          content: `${user.name} 回复了你在 "${assignment.title}" 中的评论：${body.content.trim().slice(0, 50)}${body.content.trim().length > 50 ? '...' : ''}`,
          createdAt: new Date().toISOString(),
          read: false,
          userId: parentComment.userId,
          senderName: user.name,
          type: 'COMMENT_REPLY',
          link: `/student/assignments/${params.id}`,
          assignmentId: params.id as string,
        }
        saveNotification(notification)
      }
    }

    return HttpResponse.json(ok(newComment))
  }),

  // 管理员 - 获取课程资源列表
  http.get('/api/admin/courses/:id/resources', async ({ request, params }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Admin'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const course = getCourses().find(c => c.id === params.id)
    if (!course) return HttpResponse.json(bizError(40400, '课程不存在'), { status: 404 })

    const resources = readJson<ResourceItem[]>(LS_RESOURCES, [])
    const offlineRecords = readJson<ResourceOfflineRecord[]>(LS_RESOURCE_OFFLINE_RECORDS, [])

    // 获取该课程的章节和课时
    const chapters = getChapters(params.id as string)
    const courseResources: AdminCourseResource[] = []

    for (const chapter of chapters) {
      for (const lesson of chapter.lessons) {
        if (lesson.resourceId) {
          const resource = resources.find(r => r.id === lesson.resourceId)
          if (resource) {
            const isOffline = offlineRecords.some(r => r.resourceId === resource.id)
            courseResources.push({
              ...resource,
              courseId: course.id,
              courseTitle: course.title,
              uploaderId: course.teacherId,
              uploaderName: course.teacherName,
              status: isOffline ? 'OFFLINE' : 'NORMAL',
              warningCount: 0,
            })
          }
        }
      }
    }

    return HttpResponse.json(ok(courseResources))
  }),

  // 管理员 - 警告资源上传者
  http.post('/api/admin/resources/:id/warn', async ({ request, params }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Admin'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const resources = readJson<ResourceItem[]>(LS_RESOURCES, [])
    const resource = resources.find(r => r.id === params.id)
    if (!resource) return HttpResponse.json(bizError(40400, '资源不存在'), { status: 404 })

    const body = (await request.json().catch(() => null)) as { reason?: string } | null
    if (!body?.reason?.trim()) return HttpResponse.json(bizError(40000, '请输入警告原因'), { status: 400 })

    // 找到该资源所属的课程
    const courses = getCourses()
    let courseTitle = '未知课程'
    for (const course of courses) {
      const chapters = getChapters(course.id)
      for (const chapter of chapters) {
        if (chapter.lessons.some(l => l.resourceId === params.id)) {
          courseTitle = course.title
          break
        }
      }
    }

    // 发送通知给上传者
    const notifications = readJson<NotificationItem[]>(LS_NOTIFICATIONS, [])
    notifications.unshift({
      id: `notif_${Math.random().toString(16).slice(2)}`,
      title: '资源合规提醒',
      content: `您在课程《${courseTitle}》中上传的资源《${resource.name}》存在不合规内容，请及时整改。原因：${body.reason}`,
      createdAt: new Date().toISOString(),
      read: false,
    })
    writeJson(LS_NOTIFICATIONS, notifications)

    return HttpResponse.json(ok({ success: true }))
  }),

  // 管理员 - 下架资源并通知上传者
  http.post('/api/admin/resources/:id/offline', async ({ request, params }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Admin'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const resources = readJson<ResourceItem[]>(LS_RESOURCES, [])
    const resource = resources.find(r => r.id === params.id)
    if (!resource) return HttpResponse.json(bizError(40400, '资源不存在'), { status: 404 })

    const body = (await request.json().catch(() => null)) as { reason?: string } | null
    if (!body?.reason?.trim()) return HttpResponse.json(bizError(40000, '请输入下架原因'), { status: 400 })

    // 找到该资源所属的课程
    const courses = getCourses()
    let courseId = ''
    let courseTitle = '未知课程'
    let uploaderId = ''
    let uploaderName = ''

    for (const course of courses) {
      const chapters = getChapters(course.id)
      for (const chapter of chapters) {
        if (chapter.lessons.some(l => l.resourceId === params.id)) {
          courseId = course.id
          courseTitle = course.title
          uploaderId = course.teacherId
          uploaderName = course.teacherName
          break
        }
      }
    }

    // 记录下架记录
    const offlineRecords = readJson<ResourceOfflineRecord[]>(LS_RESOURCE_OFFLINE_RECORDS, [])
    offlineRecords.push({
      id: `offline_${Math.random().toString(16).slice(2)}`,
      resourceId: resource.id,
      resourceTitle: resource.name,
      courseId,
      courseTitle,
      reason: body.reason,
      offlineBy: user.name,
      offlineAt: new Date().toISOString(),
      uploaderId,
      uploaderName,
    })
    writeJson(LS_RESOURCE_OFFLINE_RECORDS, offlineRecords)

    // 发送通知给上传者
    const notifications = readJson<NotificationItem[]>(LS_NOTIFICATIONS, [])
    notifications.unshift({
      id: `notif_${Math.random().toString(16).slice(2)}`,
      title: '资源已被下架',
      content: `您在课程《${courseTitle}》中上传的资源《${resource.name}》已被管理员下架。原因：${body.reason}`,
      createdAt: new Date().toISOString(),
      read: false,
    })
    writeJson(LS_NOTIFICATIONS, notifications)

    return HttpResponse.json(ok({ success: true }))
  }),

  // 管理员 - 获取资源下架记录
  http.get('/api/admin/resources/offline-records', async ({ request }) => {
    await delay(200)
    const user = getUserFromAuth(request)
    if (!user) return HttpResponse.json(bizError(40100, '未登录'), { status: 401 })
    if (!hasRole(user, ['Admin'])) return HttpResponse.json(bizError(40300, '无权限'), { status: 403 })

    const offlineRecords = readJson<ResourceOfflineRecord[]>(LS_RESOURCE_OFFLINE_RECORDS, [])
      .sort((a, b) => new Date(b.offlineAt).getTime() - new Date(a.offlineAt).getTime())

    return HttpResponse.json(ok(offlineRecords))
  }),
]
