export type Role = 'Guest' | 'Student' | 'Teacher' | 'Admin'

export type CourseType = 'PUBLIC' | 'PRIVATE'
export type CourseStatus = 'DRAFT' | 'PUBLISHED' | 'OFFLINE'
export type JoinStatus = 'NOT_JOINED' | 'JOINED'

export type ApiResponse<T> = {
  code: number
  message: string
  data: T
  traceId?: string
}

export type UserInfo = {
  id: string
  name: string
  roles: Role[]
  username?: string
  email?: string
  disabled?: boolean
  createdAt?: string
  updatedAt?: string
}

export type VerificationCode = {
  email: string
  code: string
  createdAt: number
  expiresAt: number
}

export type LogAction =
  | 'PUBLISH_COURSE'
  | 'UPDATE_COURSE'
  | 'PUBLISH_ASSIGNMENT'
  | 'SUBMIT_ASSIGNMENT'
  | 'CREATE_CHAPTER'
  | 'CREATE_LESSON'
  | 'PUBLISH_NOTIFICATION'
  | 'VIEW_COURSE'
  | 'VIEW_ASSIGNMENT'
  | 'LOGIN'
  | 'LOGOUT'
  | 'REGISTER'

export type SystemLog = {
  id: string
  userId: string
  userName: string
  userRole: Role
  action: LogAction
  targetType: string
  targetId?: string
  targetName?: string
  details?: string
  ip?: string
  createdAt: string
}

export type CourseSummary = {
  id: string
  title: string
  coverUrl: string
  description: string
  type: CourseType
  status: CourseStatus
  tags: string[]
  teacherId: string
  teacherName: string
  teacherUsername?: string
  updatedAt: string
}

export type CourseDetail = CourseSummary & {
  about: string
  totalLessons: number
}

export type LessonType = 'VIDEO' | 'DOC'

export type DocSubType = 'MARKDOWN' | 'WORD' | 'PPT' | 'PDF' | 'OTHER'

export type ResourceStatus = 'NORMAL' | 'REVIEWING' | 'OFFLINE'

export type Lesson = {
  id: string
  courseId: string
  chapterId: string
  title: string
  type: LessonType
  durationSec?: number
  videoUrl?: string
  docMarkdown?: string
  resourceId?: string
  docSubType?: DocSubType
  resourceStatus?: ResourceStatus | null
  resourceUnavailable?: boolean
  resourceUnavailableReason?: string
  fileUrl?: string
}

export type Chapter = {
  id: string
  courseId: string
  title: string
  order: number
  lessons: Array<
    Pick<
      Lesson,
      | 'id'
      | 'title'
      | 'type'
      | 'durationSec'
      | 'resourceId'
      | 'docSubType'
      | 'resourceStatus'
      | 'resourceUnavailable'
      | 'resourceUnavailableReason'
    >
  >
}

export type CourseAccess = {
  courseId: string
  canViewDetail: boolean
  canLearn: boolean
  joinStatus: JoinStatus
}

export type LearningRecord = {
  id: string
  userId: string
  courseId: string
  lessonId: string
  progressPct: number
  updatedAt: string
}

export type NotificationItem = {
  id: string
  title: string
  content: string
  createdAt: string
  read: boolean
  userId?: string
  courseId?: string
  courseTitle?: string
  senderName?: string
  type?: 'COMMENT_REPLY' | 'SYSTEM' | 'ASSIGNMENT' | 'COURSE'
  link?: string
  assignmentId?: string
}

export type CourseCategory = {
  id: string
  name: string
}

export type ResourceType = 'VIDEO' | 'DOC'

export type ResourceItem = {
  id: string
  courseId: string
  type: ResourceType
  status?: ResourceStatus
  name: string
  size?: number
  createdAt: string
  videoUrl?: string
  docMarkdown?: string
  docSubType?: DocSubType
  fileExt?: string
  fileUrl?: string
}

export type HistoryTargetType = 'course' | 'lesson'

export type BrowsingHistoryRecord = {
  id: string
  userId: string
  targetType: HistoryTargetType
  courseId: string
  courseTitle: string
  lessonId?: string
  lessonTitle?: string
  visitedAt: string
  createdAt: string
}

export type BrowsingHistorySettings = {
  enabled: boolean
  retentionDays: number | null
}

export type AssignmentStatus = 'DRAFT' | 'PUBLISHED' | 'SCHEDULED' | 'ARCHIVED'

export type QuestionType = 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TRUE_FALSE' | 'FILL_BLANK' | 'SUBJECTIVE' | 'FILE_UPLOAD' | 'CODE' | '编程题'

export type AssignmentQuestion = {
  id: string
  assignmentId: string
  type: QuestionType
  content: string
  options?: string[]
  answer?: string | string[]
  score: number
  order: number
  allowFileUpload?: boolean
  codeLanguage?: string
  codeTemplate?: string
  codeAnswer?: string
}

export type Assignment = {
  id: string
  courseId: string
  title: string
  description?: string
  deadline?: string
  totalScore: number
  status: AssignmentStatus
  scheduledPublishAt?: string
  createdAt: string
  updatedAt: string
  questions: AssignmentQuestion[]
  assignedTo: 'ALL' | string[]
}

export type StudentCourseItem = {
  courseId: string
  courseTitle: string
  coverUrl: string
  teacherName: string
  type: CourseType
  progressPct: number
  completedLessons: number
  totalLessons: number
  lastLearnedAt: string
  courseCreatedAt: string
}

export type StudentAssignmentItem = {
  assignmentId: string
  courseId: string
  courseTitle: string
  title: string
  description?: string
  deadline?: string
  totalScore: number
  correctCount?: number
  questionCount?: number
  status: 'PENDING' | 'SUBMITTED' | 'GRADED' | 'OVERDUE'
  submittedAt?: string
  score?: number
  createdAt: string
}

export type AssignmentAnswer = {
  questionId: string
  answer: string | string[]
  isCorrect?: boolean | null
  aiJudged?: boolean
  aiConfidence?: number
  aiFeedback?: string
  needsTeacherReview?: boolean
  judgedBy?: 'rule' | 'ai' | 'teacher'
  judgedAt?: string
  fileUrl?: string
  codeAnswer?: string
}

export type AssignmentSubmission = {
  id: string
  assignmentId: string
  studentId: string
  answers: AssignmentAnswer[]
  totalScore?: number
  correctCount?: number
  questionCount?: number
  feedback?: string
  submittedAt: string
  gradedAt?: string
}

export type AssignmentComment = {
  id: string
  assignmentId: string
  userId: string
  userName: string
  userRole: Role
  content: string
  createdAt: string
  parentId?: string
}

export type TeacherSubmissionView = {
  studentId: string
  studentName: string
  submittedAt?: string
  answers: AssignmentAnswer[]
  autoScore?: number
  totalScore?: number
  correctCount?: number
  questionCount?: number
  reviewCount?: number
  aiCheckedCount?: number
  aiFailedCount?: number
  feedback?: string
  gradedAt?: string
  status: 'NOT_SUBMITTED' | 'SUBMITTED' | 'GRADED'
}

export type GradeResult = {
  submissionId: string
  results: Record<string, boolean>
  feedback?: string
  correctCount: number
  questionCount: number
}

export type AiAssistantBackendConversation = {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  contextLabel?: string
  messageCount?: number
  lastMessagePreview?: string
}

export type AiAssistantBackendMessage = {
  id: string
  role: 'user' | 'assistant'
  content: string
  createdAt: string
}

export type AiGradeJobStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED'

export type AiGradeJobView = {
  jobId: string
  status: AiGradeJobStatus
  total: number
  processed: number
  completed: number
  reviewCount: number
  failedCount: number
  message?: string
}

export type AdminCourseResource = ResourceItem & {
  courseId: string
  courseTitle: string
  uploaderId: string
  uploaderName: string
  status: 'NORMAL' | 'REVIEWING' | 'OFFLINE'
  warningCount: number
}

export type ResourceOfflineRecord = {
  id: string
  resourceId: string
  resourceTitle: string
  courseId: string
  courseTitle: string
  reason: string
  offlineBy: string
  offlineAt: string
  uploaderId: string
  uploaderName: string
}
