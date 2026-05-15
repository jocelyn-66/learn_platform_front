<script setup lang="ts">
import { computed, watch } from 'vue'
import type { AssignmentQuestion, QuestionType } from '@/types/models'
import { Plus, Trash2 } from 'lucide-vue-next'

const props = defineProps<{
  modelValue: AssignmentQuestion
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: AssignmentQuestion): void
  (e: 'delete'): void
}>()

// 使用 computed 替代 ref + watch，确保数据正确同步
const localQuestion = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
})

// 题型列表
const questionTypes: { label: string; value: QuestionType }[] = [
  { label: '单选题', value: 'SINGLE_CHOICE' },
  { label: '多选题', value: 'MULTIPLE_CHOICE' },
  { label: '判断题', value: 'TRUE_FALSE' },
  { label: '填空题', value: 'FILL_BLANK' },
  { label: '简答题', value: 'SUBJECTIVE' },
  { label: '编程题', value: 'CODE' },
]

// 编程语言选项
const codeLanguages = [
  'JavaScript',
  'TypeScript',
  'Python',
  'Java',
  'C',
  'C++',
  'C#',
  'Go',
  'Rust',
  'PHP',
  'Ruby',
  'Swift',
  'Kotlin',
  'SQL',
  'HTML/CSS',
  '其他'
]

// 监听题型变化，重置相关字段
watch(() => localQuestion.value.type, (newType, oldType) => {
  if (newType === oldType) return
  
  const q = localQuestion.value
  
  // 根据题型重置字段
  switch (newType) {
    case 'SINGLE_CHOICE':
    case 'MULTIPLE_CHOICE':
      q.options = q.options?.length ? q.options : ['', '', '', '']
      q.answer = newType === 'SINGLE_CHOICE' ? '' : []
      break
    case 'TRUE_FALSE':
      q.options = undefined
      q.answer = 'true'
      break
    case 'FILL_BLANK':
      q.options = undefined
      q.answer = ''
      break
    case 'SUBJECTIVE':
      q.options = undefined
      q.answer = ''
      q.allowFileUpload = true
      break
    case '编程题':
    case 'CODE':
      q.options = undefined
      q.answer = undefined
      q.codeLanguage = q.codeLanguage || 'JavaScript'
      q.codeTemplate = q.codeTemplate || ''
      q.codeAnswer = q.codeAnswer || ''
      break
  }
}, { immediate: true })

function addOption() {
  if (!localQuestion.value.options) localQuestion.value.options = []
  localQuestion.value.options.push('')
}

function removeOption(index: number) {
  localQuestion.value.options?.splice(index, 1)
}

function handleDelete() {
  emit('delete')
}

// 判断是否为选择题
const isChoiceQuestion = computed(() => {
  return ['SINGLE_CHOICE', 'MULTIPLE_CHOICE'].includes(localQuestion.value.type)
})

// 判断是否为编程题
const isCodeQuestion = computed(() => {
  return localQuestion.value.type === 'CODE' || localQuestion.value.type === '编程题'
})
</script>

<template>
  <div class="border rounded p-4 mb-4 relative bg-gray-50 dark:bg-gray-800">
    <button
      class="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded hover:bg-black/5 dark:hover:bg-white/10"
      type="button"
      aria-label="删除题目"
      @click.stop.prevent="handleDelete"
    >
      <Trash2 class="h-4 w-4 text-red-500" />
    </button>
    
    <el-form label-position="top">
      <el-row :gutter="20">
        <el-col :span="18">
          <el-form-item label="题目内容">
            <el-input 
              v-model="localQuestion.content" 
              type="textarea" 
              :rows="2" 
              placeholder="请输入题目描述" 
            />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="题型">
            <el-select v-model="localQuestion.type" placeholder="选择题型" class="w-full">
              <el-option 
                v-for="t in questionTypes" 
                :key="t.value" 
                :label="t.label" 
                :value="t.value" 
              />
            </el-select>
          </el-form-item>
        </el-col>
      </el-row>

      <!-- 选择题选项 -->
      <div v-if="isChoiceQuestion" class="mt-4">
        <div class="font-medium mb-2 text-sm">选项</div>
        <div v-for="(opt, idx) in localQuestion.options" :key="idx" class="flex items-center gap-2 mb-2">
          <span class="text-gray-500 w-6">{{ String.fromCharCode(65 + idx) }}.</span>
          <el-input v-model="localQuestion.options![idx]" placeholder="选项内容" />
          <el-button type="danger" link @click="removeOption(idx)">删除</el-button>
        </div>
        <el-button type="primary" link @click="addOption">
          <Plus class="mr-1 h-4 w-4" />
          添加选项
        </el-button>

        <!-- 单选答案 -->
        <el-form-item v-if="localQuestion.type === 'SINGLE_CHOICE'" label="正确答案" class="mt-4">
          <el-select v-model="localQuestion.answer" placeholder="选择正确答案" class="w-full">
            <el-option 
              v-for="(opt, idx) in localQuestion.options" 
              :key="idx" 
              :label="`${String.fromCharCode(65 + idx)}. ${opt}`" 
              :value="String.fromCharCode(65 + idx)" 
            />
          </el-select>
        </el-form-item>

        <!-- 多选答案 -->
        <el-form-item v-if="localQuestion.type === 'MULTIPLE_CHOICE'" label="正确答案" class="mt-4">
          <el-checkbox-group v-model="(localQuestion.answer as string[])">
            <el-checkbox 
              v-for="(opt, idx) in localQuestion.options" 
              :key="idx" 
              :label="String.fromCharCode(65 + idx)"
            >
              {{ String.fromCharCode(65 + idx) }}. {{ opt }}
            </el-checkbox>
          </el-checkbox-group>
        </el-form-item>
      </div>

      <!-- 判断题答案 -->
      <el-form-item v-if="localQuestion.type === 'TRUE_FALSE'" label="正确答案" class="mt-4">
        <el-radio-group v-model="localQuestion.answer as string">
          <el-radio label="true">正确</el-radio>
          <el-radio label="false">错误</el-radio>
        </el-radio-group>
      </el-form-item>

      <!-- 填空题答案 -->
      <el-form-item v-if="localQuestion.type === 'FILL_BLANK'" label="参考答案" class="mt-4">
        <el-input 
          v-model="localQuestion.answer as string" 
          type="textarea" 
          :rows="2" 
          placeholder="请输入参考答案，多个答案用 | 分隔" 
        />
        <div class="text-xs text-gray-500 mt-1">多个答案用 | 分隔，如：答案1|答案2|答案3</div>
      </el-form-item>

      <!-- 简答题答案 -->
      <div v-if="localQuestion.type === 'SUBJECTIVE'" class="mt-4 space-y-4">
        <el-form-item label="参考答案">
          <el-input 
            v-model="localQuestion.answer as string" 
            type="textarea" 
            :rows="4" 
            placeholder="请输入参考答案" 
          />
        </el-form-item>
        
        <el-form-item>
          <el-checkbox v-model="localQuestion.allowFileUpload">
            允许学生上传文件作为答案
          </el-checkbox>
        </el-form-item>
        
        <el-alert v-if="localQuestion.allowFileUpload" type="info" :closable="false">
          学生可以上传文件作为答案。您可以在作业描述中说明要求的文件格式。
        </el-alert>
      </div>

      <!-- 编程题设置 -->
      <div v-if="isCodeQuestion" class="mt-4 space-y-4">
        <el-form-item label="编程语言">
          <el-select v-model="localQuestion.codeLanguage" placeholder="选择编程语言" class="w-full">
            <el-option 
              v-for="lang in codeLanguages" 
              :key="lang" 
              :label="lang" 
              :value="lang" 
            />
          </el-select>
        </el-form-item>

        <el-form-item label="代码模板（可选）">
          <el-input 
            v-model="localQuestion.codeTemplate" 
            type="textarea" 
            :rows="6" 
            placeholder="请输入代码模板，学生将在此基础上编写代码"
            class="font-mono"
          />
          <div class="text-xs text-gray-500 mt-1">为学生提供的初始代码框架，可为空</div>
        </el-form-item>

        <el-form-item label="参考答案代码">
          <el-input 
            v-model="localQuestion.codeAnswer" 
            type="textarea" 
            :rows="6" 
            placeholder="请输入参考答案代码"
            class="font-mono"
          />
        </el-form-item>
      </div>
    </el-form>
  </div>
</template>

<style scoped>
.font-mono {
  font-family: 'Courier New', Courier, monospace;
}
</style>
