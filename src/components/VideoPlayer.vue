<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<{
  title: string
  src?: string
  loading?: boolean
}>()

const emit = defineEmits<{
  timeupdate: [{ currentTime: number; duration: number }]
  ended: []
}>()

const videoRef = ref<HTMLVideoElement | null>(null)
const errorMessage = ref<string | null>(null)

function handleError() {
  const video = videoRef.value
  if (video && video.error) {
    const errorMap: Record<number, string> = {
      1: '视频下载被中止',
      2: '网络错误导致视频下载失败',
      3: '视频解码失败（格式不支持）',
      4: '视频格式不支持或无法访问',
    }
    errorMessage.value = errorMap[video.error.code] || `视频加载失败: ${video.error.message || '未知错误'}`
    console.error('[VideoPlayer] Video error:', video.error)
  } else {
    errorMessage.value = '视频加载失败'
  }
}

function handleLoadedMetadata() {
  const video = videoRef.value
  if (video) {
    console.log('[VideoPlayer] Video loaded, duration:', video.duration)
    errorMessage.value = null
  }
}

function handleTimeUpdate() {
  const video = videoRef.value
  if (video) {
    emit('timeupdate', {
      currentTime: video.currentTime,
      duration: video.duration,
    })
  }
}

function handleEnded() {
  console.log('[VideoPlayer] Video ended')
  emit('ended')
}

function retry() {
  errorMessage.value = null
  const video = videoRef.value
  if (video && props.src) {
    video.load()
  }
}

// 监听 src 变化
watch(
  () => props.src,
  () => {
    console.log('[VideoPlayer] src changed to:', props.src)
    errorMessage.value = null
  },
)
</script>

<template>
  <div class="app-card overflow-hidden">
    <div class="border-b border-white/10 px-4 py-3">
      <div class="truncate text-sm font-semibold">{{ title }}</div>
    </div>
    <div class="relative aspect-video w-full bg-black">
      <!-- 加载状态 -->
      <div v-show="loading" class="absolute inset-0 grid place-items-center bg-[color:var(--surface)] z-10">
        <ElSkeleton :rows="4" animated class="w-full px-6" />
      </div>

      <!-- 错误提示 -->
      <div v-if="errorMessage" class="absolute inset-0 grid place-items-center bg-[color:var(--surface)] z-20">
        <div class="text-center px-6">
          <div class="text-4xl mb-4">⚠️</div>
          <div class="text-sm text-[color:var(--muted)] mb-2">{{ errorMessage }}</div>
          <div class="text-xs text-[color:var(--muted)] mb-4 opacity-70">
            视频地址: {{ src }}
          </div>
          <div class="text-xs text-[color:var(--muted)] mb-4 opacity-70">
            提示: 请尝试直接在浏览器地址栏访问上述视频地址，检查是否可以正常播放
          </div>
          <ElButton type="primary" @click="retry">重试</ElButton>
        </div>
      </div>

      <!-- 原生视频播放器 -->
      <video
        v-if="src"
        ref="videoRef"
        :src="src"
        controls
        preload="auto"
        class="h-full w-full"
        @error="handleError"
        @loadedmetadata="handleLoadedMetadata"
        @timeupdate="handleTimeUpdate"
        @ended="handleEnded"
      />
    </div>
  </div>
</template>

<style scoped>
video {
  object-fit: contain;
}
</style>
