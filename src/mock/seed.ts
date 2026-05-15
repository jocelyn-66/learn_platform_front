import { faker } from '@faker-js/faker'
import type {
  Chapter,
  CourseDetail,
  CourseStatus,
  CourseSummary,
  CourseType,
  CourseCategory,
  LearningRecord,
  Lesson,
  LessonType,
  NotificationItem,
  ResourceItem,
  Role,
  UserInfo,
  Assignment,
  AssignmentStatus,
  AssignmentQuestion,
  QuestionType,
} from '@/types/models'
import { readJson, writeJson } from '@/lib/storage'
import {
  LS_JOINED,
  LS_CATEGORIES,
  LS_INVITE_OVERRIDE,
  LS_LEARNING_RECORDS,
  LS_NOTIFICATIONS,
  LS_RESOURCES,
  LS_SEED_CHAPTERS,
  LS_SEED_COURSES,
  LS_SEED_LESSONS,
  LS_SEED_USERS,
  LS_HISTORY,
  LS_HISTORY_SETTINGS,
  LS_USER_PASSWORDS,
  LS_ASSIGNMENTS,
  LS_ASSIGNMENT_SUBMISSIONS,
  LS_ASSIGNMENT_COMMENTS,
  LS_RESOURCE_OFFLINE_RECORDS,
} from '@/mock/keys'

type SeedOptions = {
  courseCount?: number
  chaptersPerCourse?: number
  lessonsPerChapter?: number
  learningRecordCount?: number
}

const statuses: CourseStatus[] = ['PUBLISHED', 'PUBLISHED', 'PUBLISHED', 'OFFLINE', 'DRAFT']

export function inviteCodeFor(courseId: string) {
  const overrides = readJson<Record<string, any>>(LS_INVITE_OVERRIDE, {})
  const override = overrides[courseId]
  if (typeof override === 'string' && override) return override
  if (override && typeof override === 'object' && typeof override.code === 'string' && override.code) return override.code
  const tail = courseId.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase().padStart(6, '0')
  return `INV${tail}`
}

function buildCategories(): CourseCategory[] {
  return [
    { id: 'cat_web', name: 'Web 开发' },
    { id: 'cat_ai', name: 'AI 基础' },
    { id: 'cat_design', name: '产品与设计' },
    { id: 'cat_cs', name: '计算机基础' },
  ]
}

function buildNotifications(users: UserInfo[], courses: CourseSummary[], perUser = 12): NotificationItem[] {
  const published = courses.filter((c) => c.status === 'PUBLISHED')
  const items: NotificationItem[] = []
  let seq = 1
  for (const u of users) {
    for (let i = 0; i < perUser; i += 1) {
      const c = published.length ? faker.helpers.arrayElement(published) : null
      const title = faker.helpers.arrayElement(['系统通知', '课程更新提醒', '学习进度提示', '平台公告'])
      items.push({
        id: `n_${u.id}_${String(seq).padStart(4, '0')}`,
        userId: u.id,
        title,
        content: c ? `课程：${c.title}\n\n${faker.lorem.sentences({ min: 1, max: 3 })}` : faker.lorem.sentences({ min: 1, max: 3 }),
        courseId: c?.id,
        courseTitle: c?.title,
        createdAt: faker.date.recent({ days: 25 }).toISOString(),
        read: i % 5 === 0,
      })
      seq += 1
    }
  }
  return items
}

function buildResources(courses: CourseSummary[]): Record<string, ResourceItem[]> {
  const map: Record<string, ResourceItem[]> = {}
  for (const c of courses.slice(0, 12)) {
    map[c.id] = [
      {
        id: `r_${c.id}_v1`,
        courseId: c.id,
        type: 'VIDEO',
        name: '示例视频资源',
        createdAt: faker.date.recent({ days: 20 }).toISOString(),
        videoUrl: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
      },
      {
        id: `r_${c.id}_d1`,
        courseId: c.id,
        type: 'DOC',
        name: '示例文档资源',
        createdAt: faker.date.recent({ days: 20 }).toISOString(),
        docMarkdown: faker.lorem.paragraphs(3, '\n\n'),
      },
    ]
  }
  return map
}

function buildUsers(): UserInfo[] {
  const now = new Date().toISOString()
  const users: Array<{ username: string; name: string; roles: Role[]; email: string }> = [
    { username: 'student1', name: '学员一号', roles: ['Student'], email: 'student1@example.com' },
    { username: 'student2', name: '学员二号', roles: ['Student'], email: 'student2@example.com' },
    { username: 'teacher1', name: '讲师一号', roles: ['Teacher'], email: 'teacher1@example.com' },
    { username: 'admin1', name: '管理员一号', roles: ['Admin'], email: 'admin1@example.com' },
  ]
  return users.map((u) => ({
    id: `u_${u.username}`,
    username: u.username,
    name: u.name,
    roles: u.roles,
    email: u.email,
    disabled: false,
    createdAt: now,
    updatedAt: now,
  }))
}

function buildAssignments(courses: CourseSummary[]): Assignment[] {
  const assignments: Assignment[] = []
  for (const c of courses) {
    if (Math.random() > 0.4) continue // Not all courses have assignments

    const count = faker.number.int({ min: 1, max: 5 })
    for (let i = 0; i < count; i++) {
      const status = faker.helpers.arrayElement<AssignmentStatus>(['DRAFT', 'PUBLISHED', 'SCHEDULED', 'ARCHIVED'])
      const questions: AssignmentQuestion[] = []
      const qCount = faker.number.int({ min: 2, max: 10 })
      const assignmentId = faker.string.uuid()
      
      for (let q = 0; q < qCount; q++) {
        const type = faker.helpers.arrayElement<QuestionType>(['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE', 'FILL_BLANK', 'SUBJECTIVE', 'FILE_UPLOAD', '编程题'])
        const baseQuestion = {
          id: faker.string.uuid(),
          assignmentId,
          type,
          content: faker.lorem.sentence(),
          score: 1,
          order: q + 1
        }
        
        if (['SINGLE_CHOICE', 'MULTIPLE_CHOICE'].includes(type)) {
          questions.push({
            ...baseQuestion,
            options: [faker.lorem.word(), faker.lorem.word(), faker.lorem.word(), faker.lorem.word()],
            answer: type === 'SINGLE_CHOICE' ? 'A' : ['A', 'B']
          })
        } else if (type === 'TRUE_FALSE') {
          questions.push({
            ...baseQuestion,
            answer: 'true'
          })
        } else if (type === 'FILL_BLANK') {
          questions.push({
            ...baseQuestion,
            answer: faker.lorem.word()
          })
        } else if (type === 'SUBJECTIVE') {
          questions.push({
            ...baseQuestion,
            answer: faker.lorem.paragraph()
          })
        } else if (type === '编程题') {
          questions.push({
            ...baseQuestion,
            codeLanguage: faker.helpers.arrayElement(['JavaScript', 'Python', 'Java', 'C++']),
            codeTemplate: '// 请在此编写代码\n',
            codeAnswer: faker.lorem.paragraph()
          })
        } else {
          questions.push(baseQuestion)
        }
      }

      assignments.push({
        id: assignmentId,
        courseId: c.id,
        title: `${faker.hacker.verb()} ${faker.hacker.noun()} 作业`,
        description: faker.lorem.paragraph(),
        deadline: faker.date.future().toISOString(),
        totalScore: questions.length,
        status,
        scheduledPublishAt: status === 'SCHEDULED' ? faker.date.future().toISOString() : undefined,
        createdAt: faker.date.past().toISOString(),
        updatedAt: faker.date.recent().toISOString(),
        questions,
        assignedTo: 'ALL'
      })
    }
  }
  return assignments
}

// 生成作业提交记录和评论
function buildAssignmentSubmissionsAndComments(
  assignments: Assignment[],
  users: UserInfo[]
) {
  const submissions: import('@/types/models').AssignmentSubmission[] = []
  const comments: import('@/types/models').AssignmentComment[] = []

  const publishedAssignments = assignments.filter(a => a.status === 'PUBLISHED')
  const studentUsers = users.filter(u => u.roles.includes('Student'))

  // 为每个已发布作业生成一些提交记录
  for (const assignment of publishedAssignments.slice(0, 20)) {
    // 随机选择一些学生提交作业
    const submitters = faker.helpers.arrayElements(studentUsers, { min: 0, max: 5 })

    for (const student of submitters) {
      // 生成答案
      const answers: import('@/types/models').AssignmentAnswer[] = assignment.questions.map(q => {
        let answer: string | string[] = ''

        if (q.type === 'SINGLE_CHOICE' || q.type === 'TRUE_FALSE') {
          answer = q.type === 'SINGLE_CHOICE' && q.options
            ? String.fromCharCode(65 + faker.number.int({ min: 0, max: q.options.length - 1 }))
            : faker.helpers.arrayElement(['true', 'false'])
        } else if (q.type === 'MULTIPLE_CHOICE' && q.options) {
          const count = faker.number.int({ min: 1, max: Math.min(3, q.options.length) })
          answer = faker.helpers.arrayElements(
            q.options.map((_, i) => String.fromCharCode(65 + i)),
            count
          )
        } else if (q.type === 'FILL_BLANK') {
          answer = faker.lorem.word()
        } else if (q.type === 'SUBJECTIVE') {
          answer = faker.lorem.paragraph()
        } else if (q.type === '编程题') {
          answer = faker.lorem.paragraph()
        }

        const ans: import('@/types/models').AssignmentAnswer = {
          questionId: q.id,
          answer,
        }

        if (q.type === '编程题') {
          ans.codeAnswer = answer as string
        }

        return ans
      })

      const submittedAt = faker.date.recent({ days: 10 }).toISOString()

      const isGraded = faker.datatype.boolean(0.3)
      const gradedAnswers = isGraded
        ? answers.map(answer => ({ ...answer, isCorrect: faker.datatype.boolean(0.65) }))
        : answers
      const correctCount = gradedAnswers.filter(answer => answer.isCorrect === true).length

      submissions.push({
        id: `sub_${Math.random().toString(16).slice(2)}`,
        assignmentId: assignment.id,
        studentId: student.id,
        answers: gradedAnswers,
        correctCount: isGraded ? correctCount : undefined,
        questionCount: assignment.questions.length,
        submittedAt,
        // 随机给一些提交标记为已批改
        ...(isGraded ? {
          totalScore: correctCount,
          gradedAt: faker.date.recent({ days: 5 }).toISOString(),
          feedback: faker.lorem.sentence(),
        } : {}),
      })

      // 为每个提交生成一些评论
      const commentCount = faker.number.int({ min: 0, max: 3 })
      for (let i = 0; i < commentCount; i++) {
        const commenter = faker.helpers.arrayElement(users)
        comments.push({
          id: `cmt_${Math.random().toString(16).slice(2)}`,
          assignmentId: assignment.id,
          userId: commenter.id,
          userName: commenter.name,
          userRole: commenter.roles[0] || 'Student',
          content: faker.lorem.sentence(),
          createdAt: faker.date.recent({ days: 7 }).toISOString(),
        })
      }
    }
  }

  // 为一些作业生成额外的讨论（没有提交的学生也可以参与讨论）
  for (const assignment of publishedAssignments.slice(0, 10)) {
    const discussionCount = faker.number.int({ min: 0, max: 5 })
    for (let i = 0; i < discussionCount; i++) {
      const commenter = faker.helpers.arrayElement(users)
      comments.push({
        id: `cmt_${Math.random().toString(16).slice(2)}`,
        assignmentId: assignment.id,
        userId: commenter.id,
        userName: commenter.name,
        userRole: commenter.roles[0] || 'Student',
        content: faker.lorem.sentences({ min: 1, max: 3 }),
        createdAt: faker.date.recent({ days: 7 }).toISOString(),
      })
    }
  }

  return { submissions, comments }
}

export function seedToLocalStorage(opts?: SeedOptions) {
  const courseCount = opts?.courseCount ?? 60
  const chaptersPerCourse = opts?.chaptersPerCourse ?? 2
  const lessonsPerChapter = opts?.lessonsPerChapter ?? 3
  const learningRecordCount = opts?.learningRecordCount ?? 240

  const users = buildUsers()
  writeJson(LS_SEED_USERS, users)

  writeJson(LS_HISTORY, [])
  writeJson(LS_HISTORY_SETTINGS, {})

  const passwords = readJson<Record<string, string>>(LS_USER_PASSWORDS, {})
  if (!passwords || typeof passwords !== 'object') {
    writeJson(LS_USER_PASSWORDS, {})
  }
  const nextPasswords = { ...readJson<Record<string, string>>(LS_USER_PASSWORDS, {}) }
  for (const u of users) {
    if (!nextPasswords[u.id]) nextPasswords[u.id] = '123456'
  }
  writeJson(LS_USER_PASSWORDS, nextPasswords)

  writeJson(LS_CATEGORIES, buildCategories())
  const inviteOverride = readJson<Record<string, string>>(LS_INVITE_OVERRIDE, {})
  if (!inviteOverride || typeof inviteOverride !== 'object') {
    writeJson(LS_INVITE_OVERRIDE, {})
  }

  const courses: CourseSummary[] = []
  const chaptersByCourse: Record<string, Chapter[]> = {}
  const lessonsById: Record<string, Lesson> = {}

  for (let i = 1; i <= courseCount; i += 1) {
    const id = `c_${String(i).padStart(4, '0')}`
    const type: CourseType = i % 3 === 0 ? 'PRIVATE' : 'PUBLIC'
    const status = statuses[i % statuses.length]
    const title = faker.helpers.arrayElement([
      `${faker.company.buzzVerb()} ${faker.company.buzzNoun()} 实战课`,
      `${faker.hacker.noun()} 入门到进阶`,
      `从 0 到 1：${faker.commerce.productName()}`,
      `高效掌握：${faker.word.adjective()} ${faker.word.noun()}`,
    ])

    const tags = faker.helpers.uniqueArray(() => faker.word.noun(), 3)
    const teacher = faker.helpers.arrayElement(users.filter(u => u.roles.includes('Teacher')))
    const teacherId = teacher?.id || 'u_teacher_001'
    const teacherName = teacher?.name || faker.person.fullName()
    const updatedAt = faker.date.recent({ days: 45 }).toISOString()
    const coverUrl = `https://picsum.photos/seed/${id}/640/360`

    courses.push({
      id,
      title,
      coverUrl,
      description: faker.lorem.sentence(14),
      type,
      status,
      tags,
      teacherId,
      teacherName,
      updatedAt,
    })

    const courseChapters: Chapter[] = []
    let totalLessons = 0
    for (let c = 1; c <= chaptersPerCourse; c += 1) {
      const chapterId = `ch_${id}_${String(c).padStart(2, '0')}`
      const lessons: Chapter['lessons'] = []
      for (let l = 1; l <= lessonsPerChapter; l += 1) {
        const lessonId = `ls_${id}_${String(c).padStart(2, '0')}_${String(l).padStart(2, '0')}`
        const lessonType: LessonType = l % 3 === 0 ? 'DOC' : 'VIDEO'
        const durationSec = lessonType === 'VIDEO' ? faker.number.int({ min: 180, max: 1400 }) : undefined
        lessons.push({
          id: lessonId,
          title: `${faker.number.int({ min: 1, max: 99 })} · ${faker.hacker.verb()} ${faker.hacker.noun()}`,
          type: lessonType,
          durationSec,
        })
        totalLessons += 1

        const base: Lesson = {
          id: lessonId,
          courseId: id,
          chapterId,
          title: lessons[lessons.length - 1]!.title,
          type: lessonType,
          durationSec,
        }

        lessonsById[lessonId] =
          lessonType === 'VIDEO'
            ? {
                ...base,
                videoUrl: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
              }
            : {
                ...base,
                docMarkdown: faker.lorem.paragraphs(3, '\n\n'),
              }
      }

      courseChapters.push({
        id: chapterId,
        courseId: id,
        title: faker.lorem.words({ min: 3, max: 7 }),
        order: c,
        lessons,
      })
    }
    chaptersByCourse[id] = courseChapters
    const detail: CourseDetail = {
      ...courses[courses.length - 1]!,
      about: faker.lorem.paragraphs(2, '\n\n'),
      totalLessons,
    }
    writeJson(`lp:seed:detail:${id}`, detail)
  }

  writeJson(LS_NOTIFICATIONS, buildNotifications(users, courses))

  writeJson(LS_SEED_COURSES, courses)
  writeJson(LS_SEED_CHAPTERS, chaptersByCourse)
  writeJson(LS_SEED_LESSONS, lessonsById)
  writeJson(LS_RESOURCES, buildResources(courses))

  const assignments = buildAssignments(courses)
  writeJson(LS_ASSIGNMENTS, assignments)

  // 生成作业提交记录和评论
  const { submissions, comments } = buildAssignmentSubmissionsAndComments(assignments, users)
  writeJson(LS_ASSIGNMENT_SUBMISSIONS, submissions)
  writeJson(LS_ASSIGNMENT_COMMENTS, comments)

  // 初始化资源下架记录
  writeJson(LS_RESOURCE_OFFLINE_RECORDS, [])

  const existingJoined = readJson<string[]>(LS_JOINED, [])
  if (!existingJoined.length) {
    writeJson(LS_JOINED, [])
  }

  const records: LearningRecord[] = []
  const allLessonIds = Object.keys(lessonsById)
  for (let i = 0; i < learningRecordCount; i += 1) {
    const user = users[i % users.length]!
    const lessonId = faker.helpers.arrayElement(allLessonIds)
    const lesson = lessonsById[lessonId]!
    records.push({
      id: `lr_${String(i).padStart(4, '0')}`,
      userId: user.id,
      courseId: lesson.courseId,
      lessonId,
      progressPct: faker.number.int({ min: 0, max: 100 }),
      updatedAt: faker.date.recent({ days: 20 }).toISOString(),
    })
  }
  writeJson(LS_LEARNING_RECORDS, records)
}

export function ensureSeed() {
  const courses = readJson<CourseSummary[]>(LS_SEED_COURSES, [])
  const notifications = readJson<NotificationItem[]>(LS_NOTIFICATIONS, [])
  const categories = readJson<CourseCategory[]>(LS_CATEGORIES, [])
  const inviteOverride = readJson<Record<string, string>>(LS_INVITE_OVERRIDE, {})
  const resources = readJson<Record<string, ResourceItem[]>>(LS_RESOURCES, {})
  const assignments = readJson<Assignment[]>(LS_ASSIGNMENTS, [])
  const users = readJson<UserInfo[]>(LS_SEED_USERS, [])
  const passwords = readJson<Record<string, string>>(LS_USER_PASSWORDS, {})
  const history = readJson<unknown>(LS_HISTORY, null)
  const historySettings = readJson<unknown>(LS_HISTORY_SETTINGS, null)

  const hasCore = courses.length >= 20
  const hasNotifications =
    notifications.length >= 10 && notifications.every((n) => typeof (n as any)?.userId === 'string')
  const hasCategories = categories.length >= 2
  const hasOverride = inviteOverride && typeof inviteOverride === 'object'
  const hasResources = resources && typeof resources === 'object'
  const hasAssignments = assignments && Array.isArray(assignments) && assignments.length > 0

  if (!hasCore) {
    seedToLocalStorage()
    return
  }

  if (!hasNotifications) {
    const baseUsers = users.length ? users : buildUsers()
    writeJson(LS_NOTIFICATIONS, buildNotifications(baseUsers, courses))
  }
  if (!hasCategories) {
    writeJson(LS_CATEGORIES, buildCategories())
  }
  if (!hasOverride) {
    writeJson(LS_INVITE_OVERRIDE, {})
  }
  if (!hasResources) {
    writeJson(LS_RESOURCES, buildResources(courses))
  }
  if (!hasAssignments) {
    writeJson(LS_ASSIGNMENTS, buildAssignments(courses))
  }

  if (!Array.isArray(history)) {
    writeJson(LS_HISTORY, [])
  }
  if (!historySettings || typeof historySettings !== 'object') {
    writeJson(LS_HISTORY_SETTINGS, {})
  }

  if (!users.length) {
    writeJson(LS_SEED_USERS, buildUsers())
  } else {
    const now = new Date().toISOString()
    const upgraded = users.map((u) => {
      const username = u.username ?? (u.id.startsWith('u_') ? u.id.slice(2) : u.id)
      return {
        ...u,
        username,
        disabled: u.disabled ?? false,
        createdAt: u.createdAt ?? now,
        updatedAt: u.updatedAt ?? now,
      }
    })
    writeJson(LS_SEED_USERS, upgraded)
  }

  const currentUsers = readJson<UserInfo[]>(LS_SEED_USERS, [])
  const pwOk = passwords && typeof passwords === 'object'
  const nextPw = { ...(pwOk ? passwords : {}) }
  for (const u of currentUsers) {
    if (!nextPw[u.id]) nextPw[u.id] = '123456'
  }
  writeJson(LS_USER_PASSWORDS, nextPw)
}
