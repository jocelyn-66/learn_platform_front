<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, Clock, Send, MessageCircle, User, ChevronDown, ChevronUp } from 'lucide-vue-next'
import { useStudentStore } from '@/stores/student'
import { useAuthStore } from '@/stores/auth'
import { useUiStore } from '@/stores/ui'
import type { AssignmentAnswer, AssignmentComment } from '@/types/models'
import type { CommentNode } from '@/stores/student'

const route = useRoute()
const router = useRouter()
const studentStore = useStudentStore()
const auth = useAuthStore()
const ui = useUiStore()

const assignmentId = computed(() => route.params.id as string)

// 答案状态
const answers = ref<Record<string, AssignmentAnswer>>({})
const submitting = ref(false)

// 讨论区状态
const commentContent = ref('')
const replyingTo = ref<string | null>(null)
const replyingToUser = ref<string>('')
const postingComment = ref(false)

// 展开状态
const expandedReplies = ref<Record<string, boolean>>({})

// 加载数据
onMounted(async () => {
  await studentStore.fetchAssignmentDetail(assignmentId.value)
  await studentStore.fetchAssignmentComments(assignmentId.value)

  // 初始化答案（如果有提交记录）
  if (studentStore.currentSubmission) {
    studentStore.currentSubmission.answers.forEach((ans) => {
      answers.value[ans.questionId] = ans
    })
  }
})

onUnmounted(() => {
  studentStore.clearCurrentAssignment()
})

// 是否可以提交
const canSubmit = computed(() => {
  if (!studentStore.currentAssignment) return false
  if (studentStore.currentSubmission) return false // 已提交则不能再次提交

  const assignment = studentStore.currentAssignment
  if (assignment.deadline && new Date(assignment.deadline) < new Date()) {
    return false // 已截止
  }

  return true
})

const currentQuestionCount = computed(() => studentStore.currentAssignment?.questions.length ?? 0)

const currentCorrectCount = computed(() => {
  const submission = studentStore.currentSubmission
  if (!submission) return 0
  if (submission.correctCount !== undefined) return submission.correctCount
  return submission.answers.filter(answer => answer.isCorrect === true).length
})

const isGraded = computed(() => !!studentStore.currentSubmission?.gradedAt)

function getAnswerCorrectness(questionId: string): boolean | null {
  const answer = studentStore.currentSubmission?.answers.find(item => item.questionId === questionId)
  return typeof answer?.isCorrect === 'boolean' ? answer.isCorrect : null
}

// 提交作业
async function handleSubmit() {
  if (!studentStore.currentAssignment) return

  // 检查是否所有题目都已作答
  const unansweredQuestions = studentStore.currentAssignment.questions.filter(
    (q) => !answers.value[q.id]
  )

  if (unansweredQuestions.length > 0) {
    ui.toast(`还有 ${unansweredQuestions.length} 道题目未作答`, 'warning')
    return
  }

  submitting.value = true
  try {
    await studentStore.submitAssignment(
      assignmentId.value,
      Object.values(answers.value)
    )
    ui.toast('作业提交成功', 'success')
  } catch (e: any) {
    ui.toast(e.message || '提交失败', 'error')
  } finally {
    submitting.value = false
  }
}

// 开始回复
function startReply(commentId: string, userName?: string) {
  replyingTo.value = commentId
  replyingToUser.value = userName || ''
  commentContent.value = userName ? `@${userName} ` : ''
}

// 取消回复
function cancelReply() {
  replyingTo.value = null
  replyingToUser.value = ''
  commentContent.value = ''
}

// 发表讨论
async function handlePostComment() {
  if (!commentContent.value.trim()) return

  postingComment.value = true
  try {
    await studentStore.postComment(
      assignmentId.value,
      commentContent.value,
      replyingTo.value || undefined
    )
    commentContent.value = ''
    replyingTo.value = null
    replyingToUser.value = ''
    ui.toast('评论发表成功', 'success')
  } catch (e: any) {
    ui.toast(e.message || '发表失败', 'error')
  } finally {
    postingComment.value = false
  }
}

// 切换展开/收起
function toggleReplies(commentId: string) {
  expandedReplies.value[commentId] = !expandedReplies.value[commentId]
}

// 格式化日期
function formatDate(dateStr?: string) {
  if (!dateStr) return '无截止日期'
  const date = new Date(dateStr)
  const now = new Date()
  const diff = now.getTime() - date.getTime()
  const minutes = Math.floor(diff / (1000 * 60))
  const hours = Math.floor(diff / (1000 * 60 * 60))
  const days = Math.floor(diff / (1000 * 60 * 60 * 24))

  if (minutes < 1) return '刚刚'
  if (minutes < 60) return `${minutes}分钟前`
  if (hours < 24) return `${hours}小时前`
  if (days < 7) return `${days}天前`
  return date.toLocaleDateString('zh-CN')
}

// 获取剩余时间
function getRemainingTime(dateStr?: string) {
  if (!dateStr) return null
  const diff = new Date(dateStr).getTime() - new Date().getTime()
  if (diff <= 0) return '已截止'

  const days = Math.floor(diff / (1000 * 60 * 60 * 24))
  const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60))

  if (days > 0) return `剩余 ${days} 天 ${hours} 小时`
  return `剩余 ${hours} 小时`
}

// 处理单选题答案
function handleSingleChoice(questionId: string, value: string) {
  answers.value[questionId] = { questionId, answer: value }
}

// 处理多选题答案
function handleMultipleChoice(questionId: string, values: string[]) {
  answers.value[questionId] = { questionId, answer: values }
}

// 处理文本答案
function handleTextAnswer(questionId: string, value: string) {
  answers.value[questionId] = { questionId, answer: value }
}

// 处理编程题答案
function handleCodeAnswer(questionId: string, value: string) {
  answers.value[questionId] = { questionId, answer: value, codeAnswer: value }
}
</script>

<template>
  <div class="container mx-auto px-4 py-6">
    <!-- 返回按钮 -->
    <button
      class="app-btn mb-4 flex items-center gap-2 text-sm"
      @click="router.back()"
    >
      <ArrowLeft class="h-4 w-4" />
      返回作业列表
    </button>

    <div v-if="studentStore.assignmentLoading" class="app-card p-8 text-center">
      <el-skeleton :rows="10" animated />
    </div>

    <template v-else-if="studentStore.currentAssignment">
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <!-- 左侧：作业信息和题目 -->
        <div class="lg:col-span-2 space-y-6">
          <!-- 作业信息卡片 -->
          <div class="app-card p-6">
            <div class="flex items-start justify-between mb-4">
              <div>
                <h1 class="text-2xl font-bold mb-2">{{ studentStore.currentAssignment.title }}</h1>
                <p class="text-gray-500">{{ studentStore.currentAssignment.description }}</p>
              </div>
              <div class="text-right">
                <div class="text-sm text-gray-500">题目数量</div>
                <div class="text-2xl font-bold text-brand">{{ currentQuestionCount }} 题</div>
              </div>
            </div>

            <div class="flex items-center gap-6 text-sm">
              <div class="flex items-center gap-2 text-gray-500">
                <Clock class="h-4 w-4" />
                <span>截止时间：{{ formatDate(studentStore.currentAssignment.deadline) }}</span>
              </div>
              <div v-if="getRemainingTime(studentStore.currentAssignment.deadline)" class="text-orange-500">
                {{ getRemainingTime(studentStore.currentAssignment.deadline) }}
              </div>
            </div>

            <!-- 提交状态 -->
            <div v-if="studentStore.currentSubmission" class="mt-4 p-4 bg-green-50 rounded-lg">
              <div class="flex items-center gap-2 text-green-700">
                <Send class="h-5 w-5" />
                <span class="font-semibold">已提交</span>
                <span class="text-sm">提交时间：{{ formatDate(studentStore.currentSubmission.submittedAt) }}</span>
              </div>
              <div v-if="isGraded" class="mt-2 text-lg">
                正确数量：
                <span class="font-bold text-green-600">{{ currentCorrectCount }} / {{ currentQuestionCount }} 题</span>
              </div>
            </div>
          </div>

          <!-- 题目列表 -->
          <div class="space-y-4">
            <div
              v-for="(question, index) in studentStore.currentAssignment.questions"
              :key="question.id"
              class="app-card p-6"
            >
              <div class="flex items-start gap-4">
                <div class="flex-shrink-0 w-8 h-8 rounded-full bg-brand/10 text-brand flex items-center justify-center font-semibold">
                  {{ index + 1 }}
                </div>
                <div class="flex-1">
                  <div class="flex items-center gap-2 mb-2">
                    <span class="text-sm text-gray-500">{{ question.type === 'SINGLE_CHOICE' ? '单选题' : question.type === 'MULTIPLE_CHOICE' ? '多选题' : question.type === 'TRUE_FALSE' ? '判断题' : question.type === 'FILL_BLANK' ? '填空题' : question.type === 'SUBJECTIVE' ? '简答题' : '编程题' }}</span>
                    <el-tag
                      v-if="isGraded && getAnswerCorrectness(question.id) !== null"
                      :type="getAnswerCorrectness(question.id) ? 'success' : 'danger'"
                      size="small"
                    >
                      {{ getAnswerCorrectness(question.id) ? '正确' : '错误' }}
                    </el-tag>
                  </div>
                  <p class="font-medium mb-4">{{ question.content }}</p>

                  <!-- 单选题 -->
                  <div v-if="question.type === 'SINGLE_CHOICE'" class="space-y-2">
                    <el-radio-group
                      :model-value="(answers[question.id]?.answer as string) || ''"
                      @update:model-value="(val) => handleSingleChoice(question.id, val as string)"
                      :disabled="!!studentStore.currentSubmission"
                    >
                      <el-radio
                        v-for="(option, optIndex) in question.options"
                        :key="optIndex"
                        :label="String.fromCharCode(65 + optIndex)"
                        class="block mb-2"
                      >
                        {{ String.fromCharCode(65 + optIndex) }}. {{ option }}
                      </el-radio>
                    </el-radio-group>
                  </div>

                  <!-- 多选题 -->
                  <div v-else-if="question.type === 'MULTIPLE_CHOICE'" class="space-y-2">
                    <el-checkbox-group
                      :model-value="(answers[question.id]?.answer as string[]) || []"
                      @update:model-value="(val) => handleMultipleChoice(question.id, val as string[])"
                      :disabled="!!studentStore.currentSubmission"
                    >
                      <el-checkbox
                        v-for="(option, optIndex) in question.options"
                        :key="optIndex"
                        :label="String.fromCharCode(65 + optIndex)"
                        class="block mb-2"
                      >
                        {{ String.fromCharCode(65 + optIndex) }}. {{ option }}
                      </el-checkbox>
                    </el-checkbox-group>
                  </div>

                  <!-- 判断题 -->
                  <div v-else-if="question.type === 'TRUE_FALSE'" class="space-y-2">
                    <el-radio-group
                      :model-value="(answers[question.id]?.answer as string) || ''"
                      @update:model-value="(val) => handleSingleChoice(question.id, val as string)"
                      :disabled="!!studentStore.currentSubmission"
                    >
                      <el-radio label="true">正确</el-radio>
                      <el-radio label="false">错误</el-radio>
                    </el-radio-group>
                  </div>

                  <!-- 填空题 -->
                  <div v-else-if="question.type === 'FILL_BLANK'">
                    <el-input
                      :model-value="(answers[question.id]?.answer as string) || ''"
                      @update:model-value="(val) => handleTextAnswer(question.id, val as string)"
                      placeholder="请输入答案"
                      :disabled="!!studentStore.currentSubmission"
                    />
                  </div>

                  <!-- 简答题 -->
                  <div v-else-if="question.type === 'SUBJECTIVE'">
                    <el-input
                      :model-value="(answers[question.id]?.answer as string) || ''"
                      @update:model-value="(val) => handleTextAnswer(question.id, val as string)"
                      type="textarea"
                      :rows="4"
                      placeholder="请输入答案"
                      :disabled="!!studentStore.currentSubmission"
                    />
                    <div v-if="question.allowFileUpload" class="mt-2">
                      <el-button type="primary" plain size="small" disabled>
                        上传文件（暂不支持）
                      </el-button>
                    </div>
                  </div>

                  <!-- 编程题 -->
                  <div v-else-if="question.type === 'CODE' || question.type === '编程题'">
                    <div v-if="question.codeTemplate" class="mb-2 p-3 bg-gray-50 rounded text-sm font-mono">
                      <div class="text-gray-500 mb-1">代码模板：</div>
                      <pre>{{ question.codeTemplate }}</pre>
                    </div>
                    <el-input
                      :model-value="answers[question.id]?.codeAnswer || ''"
                      @update:model-value="(val) => handleCodeAnswer(question.id, val as string)"
                      type="textarea"
                      :rows="8"
                      placeholder="请输入代码"
                      class="font-mono"
                      :disabled="!!studentStore.currentSubmission"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- 提交按钮 -->
          <div v-if="canSubmit" class="app-card p-6">
            <el-button type="primary" size="large" :loading="submitting" @click="handleSubmit">
              提交作业
            </el-button>
            <span class="ml-4 text-sm text-gray-500">提交后不可修改</span>
          </div>
        </div>

        <!-- 右侧：讨论区 -->
        <div class="lg:col-span-1">
          <div class="app-card p-4 sticky top-4">
            <div class="flex items-center gap-2 mb-4">
              <MessageCircle class="h-5 w-5" />
              <h3 class="font-semibold">作业讨论</h3>
            </div>

            <!-- 评论列表 -->
            <div v-if="studentStore.commentsLoading" class="space-y-3">
              <el-skeleton v-for="i in 3" :key="i" :rows="2" animated />
            </div>

            <div v-else-if="studentStore.assignmentComments.length > 0" class="space-y-4 max-h-[600px] overflow-y-auto mb-4">
              <!-- 一级评论 -->
              <div
                v-for="comment in studentStore.assignmentComments"
                :key="comment.id"
                class="border-b pb-4 last:border-0"
              >
                <!-- 一级评论内容 -->
                <div class="flex items-start gap-3">
                  <div class="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center flex-shrink-0">
                    <User class="h-4 w-4 text-gray-500" />
                  </div>
                  <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="font-medium text-sm">{{ comment.userName }}</span>
                      <el-tag v-if="comment.userRole === 'Teacher'" type="success" size="small">老师</el-tag>
                      <el-tag v-else-if="comment.userRole === 'Admin'" type="danger" size="small">管理员</el-tag>
                      <span class="text-xs text-gray-400">{{ formatDate(comment.createdAt) }}</span>
                    </div>
                    <p class="text-sm text-gray-700 mt-1">{{ comment.content }}</p>

                    <!-- 一级评论操作栏 -->
                    <div class="flex items-center gap-4 mt-2">
                      <button
                        class="text-sm text-gray-500 hover:text-brand transition-colors"
                        @click="startReply(comment.id, comment.userName)"
                      >
                        回复
                      </button>
                    </div>

                    <!-- 二级回复区 -->
                    <div v-if="comment.replies.length > 0" class="mt-3">
                      <!-- 显示第一条回复 -->
                      <div
                        v-if="comment.replies[0]"
                        class="flex items-start gap-2 pl-2 border-l-2 border-gray-200"
                      >
                        <div class="w-6 h-6 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0">
                          <User class="h-3 w-3 text-gray-400" />
                        </div>
                        <div class="flex-1 min-w-0">
                          <div class="flex items-center gap-2 flex-wrap">
                            <span class="font-medium text-sm">{{ comment.replies[0].userName }}</span>
                            <el-tag v-if="comment.replies[0].userRole === 'Teacher'" type="success" size="small">老师</el-tag>
                            <el-tag v-else-if="comment.replies[0].userRole === 'Admin'" type="danger" size="small">管理员</el-tag>
                            <span class="text-xs text-gray-400">{{ formatDate(comment.replies[0].createdAt) }}</span>
                          </div>
                          <p class="text-sm text-gray-700 mt-1">{{ comment.replies[0].content }}</p>
                          <button
                            class="text-sm text-gray-500 hover:text-brand transition-colors mt-1"
                            @click="startReply(comment.id, comment.replies[0].userName)"
                          >
                            回复
                          </button>
                        </div>
                      </div>

                      <!-- 展开更多回复 -->
                      <div
                        v-if="comment.replyCount > 1 && !expandedReplies[comment.id]"
                        class="mt-2 text-center"
                      >
                        <button
                          class="text-sm text-gray-500 hover:text-brand flex items-center justify-center gap-1 mx-auto transition-colors"
                          @click="toggleReplies(comment.id)"
                        >
                          共{{ comment.replyCount }}条回复，点击查看
                          <ChevronDown class="h-4 w-4" />
                        </button>
                      </div>

                      <!-- 展开后的回复列表 -->
                      <template v-if="expandedReplies[comment.id]">
                        <div
                          v-for="reply in comment.replies.slice(1)"
                          :key="reply.id"
                          class="flex items-start gap-2 pl-2 border-l-2 border-gray-200 mt-3"
                        >
                          <div class="w-6 h-6 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0">
                            <User class="h-3 w-3 text-gray-400" />
                          </div>
                          <div class="flex-1 min-w-0">
                            <div class="flex items-center gap-2 flex-wrap">
                              <span class="font-medium text-sm">{{ reply.userName }}</span>
                              <el-tag v-if="reply.userRole === 'Teacher'" type="success" size="small">老师</el-tag>
                              <el-tag v-else-if="reply.userRole === 'Admin'" type="danger" size="small">管理员</el-tag>
                              <span class="text-xs text-gray-400">{{ formatDate(reply.createdAt) }}</span>
                            </div>
                            <p class="text-sm text-gray-700 mt-1">{{ reply.content }}</p>
                            <button
                              class="text-sm text-gray-500 hover:text-brand transition-colors mt-1"
                              @click="startReply(comment.id, reply.userName)"
                            >
                              回复
                            </button>
                          </div>
                        </div>

                        <!-- 收起按钮 -->
                        <div class="mt-2 text-center">
                          <button
                            class="text-sm text-gray-500 hover:text-brand flex items-center justify-center gap-1 mx-auto transition-colors"
                            @click="toggleReplies(comment.id)"
                          >
                            收起回复
                            <ChevronUp class="h-4 w-4" />
                          </button>
                        </div>
                      </template>
                    </div>

                    <!-- 回复输入框（在该评论下方） -->
                    <div v-if="replyingTo === comment.id" class="mt-3 p-3 bg-gray-50 rounded">
                      <div class="text-sm text-gray-500 mb-2">
                        回复 {{ replyingToUser || comment.userName }}
                        <button class="text-brand hover:underline ml-2" @click="cancelReply">取消</button>
                      </div>
                      <el-input
                        v-model="commentContent"
                        type="textarea"
                        :rows="2"
                        :placeholder="`回复 ${replyingToUser || comment.userName}...`"
                        :disabled="postingComment"
                      />
                      <div class="mt-2 flex justify-end">
                        <el-button
                          type="primary"
                          size="small"
                          :loading="postingComment"
                          :disabled="!commentContent.trim()"
                          @click="handlePostComment"
                        >
                          发送
                        </el-button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div v-else class="text-center text-gray-400 py-8">
              暂无讨论，来说两句吧
            </div>

            <!-- 发表评论（全局） -->
            <div v-if="!replyingTo" class="border-t pt-4">
              <el-input
                v-model="commentContent"
                type="textarea"
                :rows="3"
                placeholder="发表你的看法..."
                :disabled="postingComment"
              />
              <div class="mt-2 flex justify-end">
                <el-button
                  type="primary"
                  :loading="postingComment"
                  :disabled="!commentContent.trim()"
                  @click="handlePostComment"
                >
                  发表
                </el-button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>

    <div v-else class="app-card p-8 text-center text-gray-500">
      作业不存在或无权访问
    </div>
  </div>
</template>

<style scoped>
.font-mono {
  font-family: 'Courier New', Courier, monospace;
}
</style>
