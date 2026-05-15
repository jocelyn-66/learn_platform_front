<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    page: number
    pageSize?: number
    total: number
    loading?: boolean
  }>(),
  {
    pageSize: 20,
    loading: false,
  },
)

const emit = defineEmits<{
  'update:page': [number]
}>()

const totalPages = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)))

const current = computed({
  get: () => Math.min(Math.max(1, props.page), totalPages.value),
  set: (v: number) => emit('update:page', v),
})
</script>

<template>
  <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
    <div class="text-xs text-[color:var(--muted)]">
      第 <span class="font-semibold text-[color:var(--text)]">{{ current }}</span> / {{ totalPages }} 页 · 共
      <span class="font-semibold text-[color:var(--text)]">{{ total }}</span> 条
    </div>
    <ElPagination
      v-model:current-page="current"
      :page-size="pageSize"
      :total="total"
      :disabled="loading"
      layout="prev, pager, next"
      class="justify-center sm:justify-end"
    />
  </div>
</template>

