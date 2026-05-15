<script setup lang="ts">
import { ref } from 'vue'

const props = defineProps<{
  src: string
  title?: string
}>()

const emit = defineEmits<{
  (e: 'time-update', payload: { currentTime: number; duration: number }): void
  (e: 'ended'): void
}>()

const videoRef = ref<HTMLVideoElement | null>(null)

function onError(e: Event) {
  const video = videoRef.value
  console.error('视频播放错误:', video?.error)
}

function onTimeUpdate() {
  const video = videoRef.value
  if (!video) return
  emit('time-update', { currentTime: video.currentTime, duration: video.duration })
}

function onEnded() {
  emit('ended')
}
</script>

<template>
  <div class="video-wrapper">
    <div v-if="title" class="video-title">{{ title }}</div>
    
    <video
      ref="videoRef"
      :src="src"
      controls
      preload="metadata"
      class="video-element"
      @error="onError"
      @timeupdate="onTimeUpdate"
      @ended="onEnded"
    />
  </div>
</template>

<style scoped>
.video-wrapper {
  width: 100%;
  max-width: 100%;
}

.video-title {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 8px;
  color: var(--text, #333);
}

.video-element {
  width: 100%;
  height: auto;
  aspect-ratio: 16/9;
  background: #000;
  border-radius: 8px;
  object-fit: contain;
}
</style>
