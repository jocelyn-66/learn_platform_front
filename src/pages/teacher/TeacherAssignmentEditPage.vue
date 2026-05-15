<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useTeacherAssignments } from '@/composables/teacher/useTeacherAssignments'
import type { Assignment, AssignmentQuestion, CourseSummary } from '@/types/models'
import QuestionEditor from '@/components/assignments/QuestionEditor.vue'
import { http } from '@/lib/http'
import { ElMessage } from 'element-plus'
import { Plus, ArrowLeft } from 'lucide-vue-next'

const route = useRoute()
const router = useRouter()
const { getAssignment, createAssignment, updateAssignment, publishAssignment } = useTeacherAssignments()

const id = route.params.id as string
const isEdit = !!id && id !== 'create'

const form = ref<Partial<Assignment>>({
  title: '',
  description: '',
  courseId: '',
  deadline: '',
  questions: [],
  assignedTo: 'ALL'
})

const courses = ref<CourseSummary[]>([])
const loading = ref(false)
let tempQuestionSeq = 0

function goBack() {
  router.back()
}

function createTempQuestionId() {
  tempQuestionSeq += 1
  return `temp_${Date.now()}_${tempQuestionSeq}`
}

function reorderQuestions(questions: AssignmentQuestion[]) {
  return questions.map((question, index) => ({
    ...question,
    order: index + 1,
  }))
}

onMounted(async () => {
  loading.value = true
  try {
    const res = await http.get('/teacher/courses')
    const data = res.data as {
      code: number
      message: string
      data: { list: CourseSummary[]; page: number; pageSize: number; total: number }
    }
    courses.value = data.data.list
  } catch {
    ElMessage.error('加载课程列表失败')
  }
  
  if (isEdit) {
    const data = await getAssignment(id)
    if (data) {
      form.value = { ...data }
    }
  }
  loading.value = false
})

function addQuestion() {
  const questions = form.value.questions ?? []
  const nextQuestion: AssignmentQuestion = {
    id: createTempQuestionId(),
    assignmentId: '',
    type: 'SINGLE_CHOICE',
    content: '',
    options: ['', '', '', ''],
    score: 1,
    order: questions.length + 1,
  }
  form.value.questions = reorderQuestions([...questions, nextQuestion])
}

function removeQuestion(questionId: string) {
  const questions = form.value.questions ?? []
  form.value.questions = reorderQuestions(questions.filter((question) => question.id !== questionId))
}

async function save(publish = false) {
  if (!form.value.title || !form.value.courseId) {
    ElMessage.warning('请填写必填项')
    return
  }

  const payload = {
    ...form.value,
    totalScore: form.value.questions?.length ?? 0,
    questions: form.value.questions?.map((question, index) => ({
      ...question,
      score: 1,
      order: index + 1
    }))
  }

  let res
  if (isEdit) {
    res = await updateAssignment(id, payload)
  } else {
    res = await createAssignment(payload)
  }

  if (res) {
    if (publish) {
      await publishAssignment(res.id)
    }
    void router.push('/teacher/assignments').catch(() => undefined)
  }
}
</script>

<template>
  <div class="space-y-4" v-loading="loading">
    <div class="app-card px-6 py-5 flex justify-between items-center">
      <div class="flex items-center gap-3">
        <el-button circle @click="goBack">
          <ArrowLeft class="h-4 w-4" />
        </el-button>
        <div class="text-lg font-semibold">{{ isEdit ? '编辑作业' : '新建作业' }}</div>
      </div>
      <div class="flex gap-2">
        <el-button @click="router.back()">取消</el-button>
        <el-button type="primary" @click="save(false)">保存草稿</el-button>
        <el-button type="success" @click="save(true)">发布作业</el-button>
      </div>
    </div>

    <div class="app-card px-6 py-6">
      <el-form label-position="top">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="作业标题" required>
              <el-input v-model="form.title" placeholder="请输入作业标题" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="所属课程" required>
              <el-select v-model="form.courseId" placeholder="选择课程" class="w-full">
                <el-option v-for="c in courses" :key="c.id" :label="c.title" :value="c.id" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>

        <el-form-item label="作业描述">
          <el-input v-model="form.description" type="textarea" :rows="3" placeholder="作业说明、注意事项等" />
        </el-form-item>

        <el-form-item label="截止时间">
          <el-date-picker 
            v-model="form.deadline" 
            type="datetime" 
            placeholder="选择截止时间" 
            value-format="YYYY-MM-DDTHH:mm:ss.SSSZ"
            class="w-full"
          />
        </el-form-item>
      </el-form>
    </div>

    <div class="app-card px-6 py-6">
      <div class="flex justify-between items-center mb-4">
        <div class="text-lg font-medium">题目列表</div>
        <el-button type="primary" @click="addQuestion">
          <Plus class="mr-1 h-4 w-4" />
          添加题目
        </el-button>
      </div>

      <div v-if="form.questions && form.questions.length > 0">
        <QuestionEditor 
          v-for="(q, index) in form.questions" 
          :key="q.id" 
          v-model="form.questions[index]"
          @delete="removeQuestion(q.id)"
        />
      </div>
      <el-empty v-else description="暂无题目，请点击上方按钮添加" />
    </div>
  </div>
</template>
