<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { http } from '@/lib/http'
import type { Assignment, TeacherSubmissionView } from '@/types/models'
import {
  autoGradeAssignment,
  getQuestionTypeName,
  getStoredCorrectness,
  needsManualGrading,
  type QuestionGradeResult
} from '@/lib/assignmentGrading'
import { AlertCircle, Check, Code, FileText, Sparkles } from 'lucide-vue-next'

const props = defineProps<{
  modelValue: boolean
  assignment: Assignment | null
  submission: TeacherSubmissionView | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'graded': []
}>()

const saving = ref(false)
const activeTab = ref('all')
const questionCorrectness = ref<Record<string, boolean | null>>({})
const feedback = ref('')

const autoGradeResult = computed(() => {
  if (!props.assignment || !props.submission) return null
  return autoGradeAssignment(props.assignment.questions, props.submission.answers)
})

const questionCount = computed(() => props.assignment?.questions.length ?? 0)

const judgedCount = computed(() => {
  if (!props.assignment) return 0
  return props.assignment.questions.filter(q => questionCorrectness.value[q.id] !== null && questionCorrectness.value[q.id] !== undefined).length
})

const correctCount = computed(() => {
  if (!props.assignment) return 0
  return props.assignment.questions.filter(q => questionCorrectness.value[q.id] === true).length
})

const hasUnjudgedQuestions = computed(() => judgedCount.value < questionCount.value)

watch(
  () => [props.submission, props.assignment] as const,
  ([submission, assignment]) => {
    if (!submission || !assignment) return

    const result = autoGradeAssignment(assignment.questions, submission.answers)
    const next: Record<string, boolean | null> = {}

    for (const question of assignment.questions) {
      const answer = submission.answers.find(a => a.questionId === question.id)
      const stored = getStoredCorrectness(answer)
      const autoResult = result.questionResults.find(qr => qr.questionId === question.id)

      next[question.id] = stored
      if (next[question.id] === null && !needsManualGrading(question.type)) {
        next[question.id] = autoResult?.isCorrect ?? false
      }
    }

    questionCorrectness.value = next
    feedback.value = submission.feedback || ''
  },
  { immediate: true }
)

function getQuestionResult(questionId: string): QuestionGradeResult | null {
  if (!autoGradeResult.value) return null
  return autoGradeResult.value.questionResults.find(qr => qr.questionId === questionId) || null
}

function getSubmissionAnswer(questionId: string) {
  if (!props.submission) return null
  return props.submission.answers.find(a => a.questionId === questionId) || null
}

function getAiMeta(questionId: string) {
  const answer = getSubmissionAnswer(questionId)
  const result = getQuestionResult(questionId)
  return {
    judgedBy: answer?.judgedBy || result?.judgedBy,
    aiJudged: answer?.aiJudged || result?.aiJudged || answer?.judgedBy === 'ai',
    aiConfidence: answer?.aiConfidence ?? result?.aiConfidence,
    aiFeedback: answer?.aiFeedback || result?.aiFeedback,
    needsTeacherReview: answer?.needsTeacherReview || result?.needsTeacherReview || false
  }
}

function formatConfidence(value?: number) {
  if (value === undefined || value === null || Number.isNaN(value)) return ''
  const normalized = value > 1 ? value : value * 100
  return `${Math.round(normalized)}%`
}

function getStudentAnswer(questionId: string) {
  const answer = getSubmissionAnswer(questionId)
  return answer?.answer || ''
}

function formatAnswer(answer?: string | string[]): string {
  if (Array.isArray(answer)) return answer.join(', ')
  return answer || ''
}

function setQuestionCorrectness(questionId: string, value: boolean) {
  questionCorrectness.value[questionId] = value
}

async function saveGrade() {
  if (!props.submission || !props.assignment) return

  if (hasUnjudgedQuestions.value) {
    ElMessage.warning('请先判断所有题目是否正确')
    return
  }

  saving.value = true
  try {
    await http.post(`/teacher/assignments/${props.assignment.id}/submissions/${props.submission.studentId}/grade`, {
      results: props.assignment.questions.map(question => ({
        questionId: question.id,
        isCorrect: questionCorrectness.value[question.id] === true,
        aiJudged: getSubmissionAnswer(question.id)?.aiJudged,
        aiConfidence: getSubmissionAnswer(question.id)?.aiConfidence,
        aiFeedback: getSubmissionAnswer(question.id)?.aiFeedback,
        needsTeacherReview: false,
        judgedBy: 'teacher'
      })),
      feedback: feedback.value
    })
    ElMessage.success('批改保存成功')
    emit('graded')
    emit('update:modelValue', false)
  } catch {
    ElMessage.error('保存失败')
  } finally {
    saving.value = false
  }
}

const codeDialog = ref({
  open: false,
  title: '',
  code: ''
})

function showCode(title: string, code: string) {
  codeDialog.value = {
    open: true,
    title,
    code: code || '// 无代码'
  }
}

const textDialog = ref({
  open: false,
  title: '',
  content: ''
})

function showTextAnswer(title: string, content: string) {
  textDialog.value = {
    open: true,
    title,
    content: content || '无答案'
  }
}
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    @update:model-value="$emit('update:modelValue', $event)"
    :title="`批改作业 - ${submission?.studentName || ''}`"
    width="900px"
    destroy-on-close
  >
    <div v-if="!assignment || !submission" class="py-8 text-center text-gray-500">
      加载中...
    </div>
    <div v-else class="space-y-4">
      <div class="flex items-center justify-between rounded-lg bg-gray-50 px-4 py-3">
        <div class="flex items-center gap-6">
          <span class="text-sm text-gray-600">
            规则题: <span class="font-medium text-green-600">{{ autoGradeResult?.autoGradedCount || 0 }}</span> 题
          </span>
          <span class="text-sm text-gray-600">
            AI/老师判断: <span class="font-medium text-orange-600">{{ autoGradeResult?.manualGradeCount || 0 }}</span> 题
          </span>
        </div>
        <div class="text-lg font-semibold">
          正确: <span class="text-primary">{{ correctCount }}</span> / {{ questionCount }} 题
        </div>
      </div>

      <el-tabs v-model="activeTab">
        <el-tab-pane label="全部题目" name="all" />
        <el-tab-pane label="规则题" name="objective" />
        <el-tab-pane label="AI/人工题" name="subjective" />
      </el-tabs>

      <div class="max-h-[500px] space-y-3 overflow-auto">
        <div
          v-for="question in assignment.questions"
          :key="question.id"
          class="rounded-lg border border-gray-200 p-4"
          :class="{
            hidden: (activeTab === 'objective' && needsManualGrading(question.type)) || (activeTab === 'subjective' && !needsManualGrading(question.type))
          }"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <el-tag size="small" :type="needsManualGrading(question.type) ? 'warning' : 'success'">
                  {{ getQuestionTypeName(question.type) }}
                </el-tag>
                <span v-if="!needsManualGrading(question.type)" class="flex items-center gap-1 text-xs text-green-600">
                  <Check class="h-3 w-3" /> 规则判断
                </span>
                <span v-else class="flex items-center gap-1 text-xs text-orange-600">
                  <AlertCircle class="h-3 w-3" /> AI/老师判断
                </span>
                <el-tag v-if="getAiMeta(question.id).aiJudged" size="small" type="primary">
                  <span class="inline-flex items-center gap-1">
                    <Sparkles class="h-3 w-3" /> AI判断
                  </span>
                </el-tag>
                <el-tag v-else-if="getAiMeta(question.id).judgedBy === 'rule'" size="small" type="success">
                  规则判断
                </el-tag>
                <el-tag v-if="getAiMeta(question.id).aiConfidence !== undefined" size="small" type="info">
                  置信度 {{ formatConfidence(getAiMeta(question.id).aiConfidence) }}
                </el-tag>
                <el-tag v-if="getAiMeta(question.id).needsTeacherReview" size="small" type="warning">
                  需老师确认
                </el-tag>
              </div>
              <div class="mt-2 text-sm">{{ question.content }}</div>
              <div
                v-if="getAiMeta(question.id).aiFeedback || getAiMeta(question.id).needsTeacherReview"
                class="mt-3 rounded bg-blue-50 px-3 py-2 text-xs leading-relaxed text-blue-700"
              >
                <div class="font-medium">AI 反馈</div>
                <div class="mt-1">
                  {{ getAiMeta(question.id).aiFeedback || '该题 AI 判断置信度较低，请老师复核后保存。' }}
                </div>
              </div>
            </div>
            <el-tag
              v-if="questionCorrectness[question.id] !== null && questionCorrectness[question.id] !== undefined"
              :type="questionCorrectness[question.id] ? 'success' : 'danger'"
              size="small"
            >
              {{ questionCorrectness[question.id] ? '正确' : '错误' }}
            </el-tag>
            <el-tag v-else type="info" size="small">待判断</el-tag>
          </div>

          <div v-if="!needsManualGrading(question.type)" class="mt-3 rounded bg-gray-50 p-3">
            <div class="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <span class="text-gray-500">学生答案:</span>
                <span class="ml-2" :class="getQuestionResult(question.id)?.isCorrect ? 'text-green-600' : 'text-red-600'">
                  {{ formatAnswer(getStudentAnswer(question.id)) || '未作答' }}
                </span>
              </div>
              <div>
                <span class="text-gray-500">正确答案:</span>
                <span class="ml-2 text-green-600">{{ formatAnswer(question.answer) }}</span>
              </div>
            </div>
            <div class="mt-3 flex items-center justify-between gap-3">
              <span :class="getQuestionResult(question.id)?.isCorrect ? 'text-green-600' : 'text-red-600'">
                {{ getQuestionResult(question.id)?.feedback }}
              </span>
              <el-button-group>
                <el-button
                  size="small"
                  :type="questionCorrectness[question.id] === true ? 'success' : ''"
                  @click="setQuestionCorrectness(question.id, true)"
                >
                  正确
                </el-button>
                <el-button
                  size="small"
                  :type="questionCorrectness[question.id] === false ? 'danger' : ''"
                  @click="setQuestionCorrectness(question.id, false)"
                >
                  错误
                </el-button>
              </el-button-group>
            </div>
          </div>

          <div v-else-if="question.type === '编程题' || question.type === 'CODE'" class="mt-3 space-y-2">
            <div class="flex items-center gap-2">
              <el-button size="small" @click="showCode('学生代码', getStudentAnswer(question.id) as string)">
                <Code class="mr-1 h-4 w-4" /> 查看学生代码
              </el-button>
              <el-button size="small" type="info" plain @click="showCode('参考答案', question.codeAnswer || '')">
                <Code class="mr-1 h-4 w-4" /> 查看参考答案
              </el-button>
            </div>
            <div class="flex items-center justify-between rounded bg-gray-50 p-3">
              <span class="text-sm text-gray-500">老师判断:</span>
              <el-button-group>
                <el-button
                  size="small"
                  :type="questionCorrectness[question.id] === true ? 'success' : ''"
                  @click="setQuestionCorrectness(question.id, true)"
                >
                  正确
                </el-button>
                <el-button
                  size="small"
                  :type="questionCorrectness[question.id] === false ? 'danger' : ''"
                  @click="setQuestionCorrectness(question.id, false)"
                >
                  错误
                </el-button>
              </el-button-group>
            </div>
          </div>

          <div v-else class="mt-3 space-y-2">
            <div class="flex items-center gap-2">
              <el-button size="small" @click="showTextAnswer('学生答案', formatAnswer(getStudentAnswer(question.id)))">
                <FileText class="mr-1 h-4 w-4" /> 查看学生答案
              </el-button>
            </div>
            <div class="flex items-center justify-between rounded bg-gray-50 p-3">
              <span class="text-sm text-gray-500">老师判断:</span>
              <el-button-group>
                <el-button
                  size="small"
                  :type="questionCorrectness[question.id] === true ? 'success' : ''"
                  @click="setQuestionCorrectness(question.id, true)"
                >
                  正确
                </el-button>
                <el-button
                  size="small"
                  :type="questionCorrectness[question.id] === false ? 'danger' : ''"
                  @click="setQuestionCorrectness(question.id, false)"
                >
                  错误
                </el-button>
              </el-button-group>
            </div>
          </div>
        </div>
      </div>

      <div class="rounded-lg border border-gray-200 p-4">
        <div class="mb-2 text-sm font-medium">评语</div>
        <el-input
          v-model="feedback"
          type="textarea"
          :rows="3"
          placeholder="请输入评语（可选）"
        />
      </div>
    </div>

    <template #footer>
      <div class="flex items-center justify-between">
        <div class="text-lg font-semibold">
          正确: <span class="text-primary">{{ correctCount }}</span> / {{ questionCount }} 题
          <span v-if="hasUnjudgedQuestions" class="ml-2 text-sm font-normal text-orange-600">
            还有 {{ questionCount - judgedCount }} 题待判断
          </span>
        </div>
        <div class="flex items-center gap-2">
          <el-button @click="$emit('update:modelValue', false)">取消</el-button>
          <el-button type="primary" :loading="saving" :disabled="hasUnjudgedQuestions" @click="saveGrade">
            保存批改
          </el-button>
        </div>
      </div>
    </template>
  </el-dialog>

  <el-dialog v-model="codeDialog.open" :title="codeDialog.title" width="700px">
    <pre class="max-h-[500px] overflow-auto rounded bg-gray-900 p-4 text-sm text-gray-100">{{ codeDialog.code }}</pre>
  </el-dialog>

  <el-dialog v-model="textDialog.open" :title="textDialog.title" width="600px">
    <div class="max-h-[400px] overflow-auto rounded bg-gray-50 p-4 text-sm">{{ textDialog.content }}</div>
  </el-dialog>
</template>
