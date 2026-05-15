<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import gsap from 'gsap'

const props = withDefaults(
  defineProps<{
    value: number
    size?: number
    stroke?: number
    label?: string
  }>(),
  {
    size: 84,
    stroke: 10,
  },
)

const rootEl = ref<HTMLElement | null>(null)
const fired = ref(false)

const clamped = computed(() => Math.max(0, Math.min(100, props.value)))

const r = computed(() => (props.size - props.stroke) / 2)
const c = computed(() => 2 * Math.PI * r.value)
const dash = computed(() => (c.value * (100 - clamped.value)) / 100)

function spawnConfetti() {
  const root = rootEl.value
  if (!root) return

  const count = 28
  const particles: HTMLSpanElement[] = []

  for (let i = 0; i < count; i += 1) {
    const el = document.createElement('span')
    el.style.position = 'absolute'
    el.style.left = '50%'
    el.style.top = '50%'
    el.style.width = `${6 + Math.random() * 6}px`
    el.style.height = `${3 + Math.random() * 4}px`
    el.style.borderRadius = '999px'
    el.style.background =
      Math.random() > 0.5 ? 'rgba(63,140,255,1)' : 'rgba(80,200,120,1)'
    el.style.transform = 'translate(-50%, -50%)'
    el.style.opacity = '0'
    root.appendChild(el)
    particles.push(el)
  }

  const tl = gsap.timeline({
    onComplete: () => {
      particles.forEach((p) => p.remove())
    },
  })

  particles.forEach((p) => {
    const angle = Math.random() * Math.PI * 2
    const dist = 26 + Math.random() * 26
    const x = Math.cos(angle) * dist
    const y = Math.sin(angle) * dist - 10
    tl.to(
      p,
      {
        duration: 0.7,
        x,
        y,
        opacity: 1,
        rotation: (Math.random() - 0.5) * 360,
        ease: 'power3.out',
      },
      0,
    ).to(
      p,
      {
        duration: 0.45,
        opacity: 0,
        ease: 'power2.in',
      },
      0.35,
    )
  })
}

watch(
  () => clamped.value,
  (v) => {
    if (v >= 100 && !fired.value) {
      fired.value = true
      spawnConfetti()
    }
    if (v < 100) {
      fired.value = false
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  fired.value = false
})
</script>

<template>
  <div ref="rootEl" class="relative inline-grid place-items-center">
    <svg :width="size" :height="size" class="block">
      <circle
        :cx="size / 2"
        :cy="size / 2"
        :r="r"
        fill="none"
        stroke="rgba(148,163,184,0.25)"
        :stroke-width="stroke"
      />
      <circle
        :cx="size / 2"
        :cy="size / 2"
        :r="r"
        fill="none"
        stroke="var(--brand)"
        :stroke-width="stroke"
        stroke-linecap="round"
        :stroke-dasharray="c"
        :stroke-dashoffset="dash"
        :transform="`rotate(-90 ${size / 2} ${size / 2})`"
      />
    </svg>
    <div class="absolute inset-0 grid place-items-center">
      <div class="text-center leading-tight">
        <div class="text-sm font-semibold">{{ Math.round(clamped) }}%</div>
        <div v-if="label" class="text-[11px] text-[color:var(--muted)]">{{ label }}</div>
      </div>
    </div>
  </div>
</template>

