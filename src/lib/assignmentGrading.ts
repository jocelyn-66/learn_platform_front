import type { AssignmentQuestion, AssignmentAnswer, QuestionType } from '@/types/models'

export interface QuestionGradeResult {
  questionId: string
  isCorrect: boolean | null
  studentAnswer: string | string[]
  correctAnswer?: string | string[]
  feedback?: string
  judgedBy?: 'rule' | 'ai' | 'teacher'
  aiJudged?: boolean
  aiConfidence?: number
  aiFeedback?: string
  needsTeacherReview?: boolean
}

export interface AutoGradeResult {
  correctCount: number
  questionCount: number
  questionResults: QuestionGradeResult[]
  autoGradedCount: number
  manualGradeCount: number
  totalScore: number
  maxScore: number
}

const objectiveTypes: QuestionType[] = ['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE']

function normalizeText(value: unknown): string {
  return String(value ?? '').trim().toLowerCase()
}

function compactText(value: unknown): string {
  return normalizeText(value).replace(/\s+/g, '')
}

function asArray(value: string | string[] | undefined): string[] {
  if (Array.isArray(value)) return value
  if (value === undefined || value === '') return []
  return [value]
}

export function getStoredCorrectness(answer: AssignmentAnswer | undefined): boolean | null {
  if (!answer) return null
  if (typeof answer.isCorrect === 'boolean') return answer.isCorrect

  const legacyScore = (answer as AssignmentAnswer & { score?: unknown }).score
  if (legacyScore !== undefined) {
    const numeric = Number(legacyScore)
    return Number.isFinite(numeric) ? numeric > 0 : false
  }

  return null
}

export function isObjectiveQuestion(type: QuestionType): boolean {
  return objectiveTypes.includes(type)
}

export function isAnswerCorrect(
  studentAnswer: string | string[],
  correctAnswer: string | string[] | undefined,
  type: QuestionType
): boolean {
  if (correctAnswer === undefined) return false

  if (type === 'MULTIPLE_CHOICE') {
    const student = asArray(studentAnswer).map(normalizeText).sort().join(',')
    const correct = asArray(correctAnswer).map(normalizeText).sort().join(',')
    return student === correct
  }

  if (type === 'FILL_BLANK') {
    const student = compactText(studentAnswer)
    const correctOptions = String(correctAnswer).split('|').map(compactText)
    return correctOptions.includes(student)
  }

  return normalizeText(studentAnswer) === normalizeText(correctAnswer)
}

function gradeQuestion(
  question: AssignmentQuestion,
  answer: AssignmentAnswer | undefined
): QuestionGradeResult {
  const studentAnswer = answer?.answer ?? ''
  const correctAnswer = question.answer

  if (isObjectiveQuestion(question.type)) {
    const stored = getStoredCorrectness(answer)
    const isCorrect = stored ?? isAnswerCorrect(studentAnswer, correctAnswer, question.type)
    return {
      questionId: question.id,
      isCorrect,
      studentAnswer,
      correctAnswer,
      feedback: answer?.aiFeedback || (isCorrect ? '回答正确' : '回答错误'),
      judgedBy: answer?.judgedBy || 'rule',
      aiJudged: answer?.aiJudged,
      aiConfidence: answer?.aiConfidence,
      aiFeedback: answer?.aiFeedback,
      needsTeacherReview: answer?.needsTeacherReview
    }
  }

  return {
    questionId: question.id,
    isCorrect: getStoredCorrectness(answer),
    studentAnswer,
    correctAnswer,
    feedback: answer?.aiFeedback || '需要老师判断',
    judgedBy: answer?.judgedBy,
    aiJudged: answer?.aiJudged,
    aiConfidence: answer?.aiConfidence,
    aiFeedback: answer?.aiFeedback,
    needsTeacherReview: answer?.needsTeacherReview
  }
}

export function autoGradeAssignment(
  questions: AssignmentQuestion[],
  answers: AssignmentAnswer[]
): AutoGradeResult {
  const questionResults: QuestionGradeResult[] = []
  let correctCount = 0
  let autoGradedCount = 0
  let manualGradeCount = 0

  for (const question of questions) {
    const answer = answers.find(a => a.questionId === question.id)
    const result = gradeQuestion(question, answer)
    questionResults.push(result)

    if (isObjectiveQuestion(question.type)) {
      autoGradedCount++
      if (result.isCorrect) correctCount++
    } else {
      manualGradeCount++
    }
  }

  return {
    correctCount,
    questionCount: questions.length,
    questionResults,
    autoGradedCount,
    manualGradeCount,
    totalScore: correctCount,
    maxScore: questions.length
  }
}

export function calculateObjectiveCorrectCount(
  questions: AssignmentQuestion[],
  answers: AssignmentAnswer[]
): number {
  return questions.reduce((count, question) => {
    if (!isObjectiveQuestion(question.type)) return count
    const answer = answers.find(a => a.questionId === question.id)
    return gradeQuestion(question, answer).isCorrect ? count + 1 : count
  }, 0)
}

export function calculateCorrectCount(
  questions: AssignmentQuestion[],
  answers: AssignmentAnswer[]
): number {
  return questions.reduce((count, question) => {
    const answer = answers.find(a => a.questionId === question.id)
    return getStoredCorrectness(answer) === true ? count + 1 : count
  }, 0)
}

export function calculateObjectiveScore(
  questions: AssignmentQuestion[],
  answers: AssignmentAnswer[]
): number {
  return calculateObjectiveCorrectCount(questions, answers)
}

export function needsManualGrading(type: QuestionType): boolean {
  return !isObjectiveQuestion(type)
}

export function getQuestionTypeName(type: QuestionType): string {
  const map: Record<QuestionType, string> = {
    SINGLE_CHOICE: '单选题',
    MULTIPLE_CHOICE: '多选题',
    TRUE_FALSE: '判断题',
    FILL_BLANK: '填空题',
    SUBJECTIVE: '简答题',
    FILE_UPLOAD: '文件上传',
    CODE: '编程题',
    编程题: '编程题'
  }
  return map[type] || type
}
