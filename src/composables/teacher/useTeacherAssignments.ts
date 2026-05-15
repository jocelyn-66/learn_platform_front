import { ref, computed, reactive } from 'vue'
import type { Assignment, ApiResponse, CourseSummary, AssignmentQuestion, AssignmentStatus, QuestionType } from '@/types/models'
import { http } from '@/lib/http'
import { ElMessage } from 'element-plus'

export interface AssignmentFilter {
  keyword?: string
  courseId?: string
  status?: AssignmentStatus
}

type AssignmentMutationPayload = Partial<Omit<Assignment, 'questions'>> & {
  questions?: Array<Partial<AssignmentQuestion>>
}

type AssignmentExportQuestion = Pick<
  AssignmentQuestion,
  | 'type'
  | 'content'
  | 'options'
  | 'answer'
  | 'score'
  | 'order'
  | 'allowFileUpload'
  | 'codeLanguage'
  | 'codeTemplate'
  | 'codeAnswer'
>

export interface AssignmentExportFile {
  schema: 'lp-assignment-export'
  version: 1
  exportedAt: string
  source: {
    assignmentId: string
    courseId: string
    courseTitle: string
    status: AssignmentStatus
  }
  assignment: {
    title: string
    description?: string
    deadline?: string | null
    assignedTo: 'ALL' | string[]
    questions: AssignmentExportQuestion[]
  }
}

export class AssignmentImportNeedsCourseError extends Error {
  exportFile: AssignmentExportFile

  constructor(exportFile: AssignmentExportFile) {
    super('请选择要导入到的课程')
    this.name = 'AssignmentImportNeedsCourseError'
    this.exportFile = exportFile
    Object.setPrototypeOf(this, AssignmentImportNeedsCourseError.prototype)
  }
}

const EXPORT_SCHEMA = 'lp-assignment-export'
const EXPORT_VERSION = 1
const VALID_QUESTION_TYPES = new Set<QuestionType>([
  'SINGLE_CHOICE',
  'MULTIPLE_CHOICE',
  'TRUE_FALSE',
  'FILL_BLANK',
  'SUBJECTIVE',
  'FILE_UPLOAD',
  'CODE',
  '编程题',
])

function normalizeQuestionType(type: QuestionType): QuestionType {
  return type === '编程题' ? 'CODE' : type
}

function sanitizeFilename(text: string) {
  const name = text.replace(/[\\/:*?"<>|]/g, '_').trim()
  return name ? name.slice(0, 48) : 'assignment'
}

function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

function normalizeExportQuestion(question: AssignmentQuestion, index: number): AssignmentExportQuestion {
  return {
    type: normalizeQuestionType(question.type),
    content: question.content,
    options: Array.isArray(question.options) ? [...question.options] : [],
    answer: Array.isArray(question.answer) ? [...question.answer] : question.answer ?? [],
    score: Number(question.score ?? 1),
    order: index + 1,
    allowFileUpload: Boolean(question.allowFileUpload),
    codeLanguage: question.codeLanguage || '',
    codeTemplate: question.codeTemplate || '',
    codeAnswer: question.codeAnswer || '',
  }
}

function assertAssignmentExportFile(value: unknown): AssignmentExportFile {
  const record = value as Partial<AssignmentExportFile> | null
  if (!record || typeof record !== 'object') {
    throw new Error('导入文件格式错误')
  }
  if (record.schema !== EXPORT_SCHEMA || record.version !== EXPORT_VERSION) {
    throw new Error('导入文件版本不匹配')
  }
  if (!record.assignment || typeof record.assignment !== 'object') {
    throw new Error('导入文件缺少作业内容')
  }
  if (!record.assignment.title || typeof record.assignment.title !== 'string') {
    throw new Error('导入文件缺少作业标题')
  }
  if (!Array.isArray(record.assignment.questions)) {
    throw new Error('导入文件缺少题目字段')
  }
  record.assignment.questions.forEach((question, index) => {
    if (!question || typeof question !== 'object') {
      throw new Error(`第 ${index + 1} 题格式错误`)
    }
    if (!VALID_QUESTION_TYPES.has(question.type)) {
      throw new Error(`第 ${index + 1} 题题型不支持`)
    }
    if (typeof question.content !== 'string') {
      throw new Error(`第 ${index + 1} 题缺少题目内容`)
    }
  })
  return record as AssignmentExportFile
}

async function readAssignmentExportFile(file: File): Promise<AssignmentExportFile> {
  if (!file.name.toLowerCase().endsWith('.json') && file.type && file.type !== 'application/json') {
    throw new Error('请选择 JSON 格式的作业模板文件')
  }
  const text = await file.text()
  try {
    return assertAssignmentExportFile(JSON.parse(text))
  } catch (e: any) {
    if (e instanceof SyntaxError) throw new Error('导入文件不是有效的 JSON')
    throw e
  }
}

export function useTeacherAssignments(courseId?: string) {
  const loading = ref(false)
  const assignments = ref<Assignment[]>([])
  const courses = ref<CourseSummary[]>([])

  // 筛选条件
  const filter = reactive<AssignmentFilter>({
    keyword: undefined,
    courseId: courseId || undefined,
    status: undefined,
  })

  // 课程ID到课程名称的映射
  const courseMap = computed(() => {
    const map: Record<string, string> = {}
    for (const course of courses.value) {
      map[course.id] = course.title
    }
    return map
  })

  // 获取课程列表
  const fetchCourses = async () => {
    try {
      const res = await http.get<ApiResponse<{ list: CourseSummary[]; page: number; pageSize: number; total: number }>>('/teacher/courses', {
        params: { pageSize: 100 },
      })
      courses.value = res.data.data.list
    } catch (e: any) {
      console.error('加载课程列表失败', e)
    }
  }

  const fetchAssignments = async (filterParams?: AssignmentFilter) => {
    loading.value = true
    try {
      // 构建查询参数
      const params: Record<string, string> = {}
      const keywordParam = filterParams?.keyword ?? filter.keyword
      const courseIdParam = filterParams?.courseId ?? filter.courseId
      const statusParam = filterParams?.status ?? filter.status

      if (keywordParam) params.keyword = keywordParam
      if (courseIdParam) params.courseId = courseIdParam
      if (statusParam) params.status = statusParam

      // 同时获取作业列表和课程列表
      const [assignmentsRes] = await Promise.all([
        http.get<ApiResponse<{ list: Assignment[]; page: number; pageSize: number; total: number }>>('/teacher/assignments', { params }),
        fetchCourses()
      ])
      assignments.value = assignmentsRes.data.data.list
    } catch (e: any) {
      const msg = (e?.response?.data?.message as string | undefined) ?? (e?.message as string | undefined) ?? '加载作业失败'
      ElMessage.error(msg)
    } finally {
      loading.value = false
    }
  }

  const resetFilter = () => {
    filter.keyword = undefined
    filter.courseId = undefined
    filter.status = undefined
  }

  const createAssignment = async (data: AssignmentMutationPayload, opts?: { silent?: boolean }) => {
    try {
      const res = await http.post<ApiResponse<Assignment>>('/teacher/assignments', data)
      if (!opts?.silent) ElMessage.success('作业创建成功')
      await fetchAssignments()
      return res.data.data
    } catch (e: any) {
      const msg = (e?.response?.data?.message as string | undefined) ?? (e?.message as string | undefined) ?? '创建失败'
      ElMessage.error(msg)
      return null
    }
  }

  const updateAssignment = async (id: string, data: AssignmentMutationPayload) => {
    try {
      const res = await http.put<ApiResponse<Assignment>>(`/teacher/assignments/${id}`, data)
      ElMessage.success('作业更新成功')
      await fetchAssignments()
      return res.data.data
    } catch (e: any) {
      const msg = (e?.response?.data?.message as string | undefined) ?? (e?.message as string | undefined) ?? '更新失败'
      ElMessage.error(msg)
      return null
    }
  }

  const deleteAssignment = async (id: string) => {
    try {
      await http.delete<ApiResponse<boolean>>(`/teacher/assignments/${id}`)
      ElMessage.success('作业删除成功')
      await fetchAssignments()
      return true
    } catch (e: any) {
      const msg = (e?.response?.data?.message as string | undefined) ?? (e?.message as string | undefined) ?? '删除失败'
      ElMessage.error(msg)
      return false
    }
  }

  const publishAssignment = async (id: string, scheduledAt?: string) => {
    try {
      await http.post<ApiResponse<boolean>>(`/teacher/assignments/${id}/publish`, { scheduledAt })
      ElMessage.success(scheduledAt ? '作业已设为定时发布' : '作业已发布')
      await fetchAssignments()
      return true
    } catch (e: any) {
      const msg = (e?.response?.data?.message as string | undefined) ?? (e?.message as string | undefined) ?? '发布失败'
      ElMessage.error(msg)
      return false
    }
  }
  
  const getAssignment = async (id: string) => {
     try {
      const res = await http.get<ApiResponse<Assignment>>(`/teacher/assignments/${id}`)
      return res.data.data
    } catch (e: any) {
      const msg = (e?.response?.data?.message as string | undefined) ?? (e?.message as string | undefined) ?? '加载作业详情失败'
      ElMessage.error(msg)
      return null
    }
  }

  const exportAssignment = async (id: string) => {
    const assignment = await getAssignment(id)
    if (!assignment) return false
    if (assignment.status !== 'PUBLISHED') {
      ElMessage.warning('只能导出已发布的作业')
      return false
    }
    if (!courses.value.length) {
      await fetchCourses()
    }

    const exportFile: AssignmentExportFile = {
      schema: EXPORT_SCHEMA,
      version: EXPORT_VERSION,
      exportedAt: new Date().toISOString(),
      source: {
        assignmentId: assignment.id,
        courseId: assignment.courseId,
        courseTitle: courseMap.value[assignment.courseId] || '未知课程',
        status: assignment.status,
      },
      assignment: {
        title: assignment.title,
        description: assignment.description || '',
        deadline: assignment.deadline || null,
        assignedTo: assignment.assignedTo || 'ALL',
        questions: (assignment.questions || []).map(normalizeExportQuestion),
      },
    }

    downloadJson(`lp-assignment-export-v1-${sanitizeFilename(assignment.title)}.json`, exportFile)
    ElMessage.success('作业已导出')
    return true
  }

  const importAssignmentDraft = async (input: File | AssignmentExportFile, targetCourseId?: string) => {
    const exportFile = input instanceof File ? await readAssignmentExportFile(input) : assertAssignmentExportFile(input)
    if (!courses.value.length) {
      await fetchCourses()
    }

    const sourceCourseId = exportFile.source?.courseId
    const sourceCourseAvailable = Boolean(sourceCourseId && courses.value.some((course) => course.id === sourceCourseId))
    const courseIdToUse = targetCourseId || (sourceCourseAvailable ? sourceCourseId : '')
    if (!courseIdToUse) {
      throw new AssignmentImportNeedsCourseError(exportFile)
    }
    if (!courses.value.some((course) => course.id === courseIdToUse)) {
      throw new Error('请选择当前账号可管理的课程')
    }

    const questions = exportFile.assignment.questions.map((question, index) => ({
      type: normalizeQuestionType(question.type),
      content: question.content,
      options: Array.isArray(question.options) ? [...question.options] : [],
      answer: Array.isArray(question.answer) ? [...question.answer] : question.answer ?? [],
      score: Number(question.score ?? 1),
      order: index + 1,
      allowFileUpload: Boolean(question.allowFileUpload),
      codeLanguage: question.codeLanguage || '',
      codeTemplate: question.codeTemplate || '',
      codeAnswer: question.codeAnswer || '',
    }))

    const created = await createAssignment(
      {
        courseId: courseIdToUse,
        title: exportFile.assignment.title,
        description: exportFile.assignment.description || '',
        deadline: exportFile.assignment.deadline || undefined,
        assignedTo: exportFile.assignment.assignedTo || 'ALL',
        questions,
      },
      { silent: true },
    )
    if (created) {
      ElMessage.success('作业已导入为草稿')
    }
    return created
  }

  return {
    loading,
    assignments,
    courses,
    courseMap,
    filter,
    fetchAssignments,
    resetFilter,
    createAssignment,
    updateAssignment,
    deleteAssignment,
    publishAssignment,
    getAssignment,
    exportAssignment,
    importAssignmentDraft
  }
}
