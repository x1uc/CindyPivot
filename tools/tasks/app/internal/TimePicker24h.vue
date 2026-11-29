<script setup lang="ts">
const props = defineProps<{
  modelValue: string
  ariaLabel?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'))

const isOpen = ref(false)
const rootRef = ref<HTMLElement | null>(null)

const currentHour = computed(() => {
  const parts = (props.modelValue || '09:00').split(':')
  return (parts[0] || '09').padStart(2, '0')
})

const currentMinute = computed(() => {
  const parts = (props.modelValue || '09:00').split(':')
  return (parts[1] || '00').padStart(2, '0')
})

const selectHour = (hh: string) => {
  emit('update:modelValue', `${hh}:${currentMinute.value}`)
}

const selectMinute = (mm: string) => {
  emit('update:modelValue', `${currentHour.value}:${mm}`)
  isOpen.value = false
}

const onDocClick = (event: MouseEvent) => {
  if (!isOpen.value) return
  const target = event.target as Node | null
  if (rootRef.value && target && !rootRef.value.contains(target)) {
    isOpen.value = false
  }
}

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape' && isOpen.value) {
    isOpen.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', onDocClick)
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick)
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div ref="rootRef" class="tp-wrap">
    <button
      type="button"
      class="tp-trigger"
      :class="{ 'is-open': isOpen }"
      :aria-expanded="isOpen"
      :aria-label="ariaLabel || '选择提醒时间'"
      @click="isOpen = !isOpen"
    >
      <span class="tp-value">{{ currentHour }}:{{ currentMinute }}</span>
      <svg
        viewBox="0 0 16 16"
        width="12"
        height="12"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="square"
        class="tp-caret"
        aria-hidden="true"
      >
        <polyline points="4 6 8 10 12 6" />
      </svg>
    </button>

    <div v-if="isOpen" class="tp-popover" role="dialog" aria-label="24小时制时间选择">
      <div class="tp-section">
        <div class="tp-head">时 (24h)</div>
        <div class="tp-hour-grid">
          <button
            v-for="hh in HOURS"
            :key="hh"
            type="button"
            class="tp-cell"
            :class="{ 'is-selected': hh === currentHour }"
            @click="selectHour(hh)"
          >
            {{ hh }}
          </button>
        </div>
      </div>

      <div class="tp-section tp-section-min">
        <div class="tp-head">分</div>
        <div class="tp-min-grid">
          <button
            v-for="mm in MINUTES"
            :key="mm"
            type="button"
            class="tp-cell"
            :class="{ 'is-selected': mm === currentMinute }"
            @click="selectMinute(mm)"
          >
            {{ mm }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tp-wrap {
  position: relative;
  flex-shrink: 0;
}

.tp-trigger {
  width: 96px;
  height: 36px;
  padding: 0 10px;
  border: 1px solid var(--wb-border);
  border-radius: 0;
  background: var(--wb-surface);
  color: var(--wb-ink);
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  user-select: none;
}

.tp-trigger:hover,
.tp-trigger.is-open {
  border-color: var(--wb-accent);
}

.tp-value {
  font-family: var(--wb-font-mono);
  font-size: 13.5px;
  font-weight: 600;
}

.tp-caret {
  color: var(--wb-muted);
}

.tp-popover {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  z-index: 40;
  display: flex;
  background: var(--wb-surface);
  border: 1px solid var(--wb-border-strong);
  border-radius: 0;
}

.tp-section {
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.tp-section-min {
  border-left: 1px solid var(--wb-border);
}

.tp-head {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--wb-muted);
}

.tp-hour-grid {
  display: grid;
  grid-template-columns: repeat(4, 34px);
  gap: 3px;
}

.tp-min-grid {
  display: grid;
  grid-template-columns: repeat(2, 36px);
  gap: 3px;
}

.tp-cell {
  height: 28px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 0;
  background: transparent;
  color: var(--wb-ink);
  font-family: var(--wb-font-mono);
  font-size: 12.5px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.tp-cell:hover {
  background: var(--wb-hover);
  border-color: var(--wb-border);
}

.tp-cell.is-selected {
  background: var(--wb-btn-primary-bg);
  color: var(--wb-btn-primary-fg);
  border-color: var(--wb-btn-primary-bg);
  font-weight: 700;
}

@media (max-width: 520px) {
  .tp-popover {
    flex-direction: column;
  }

  .tp-section-min {
    border-left: none;
    border-top: 1px solid var(--wb-border);
  }

  .tp-min-grid {
    grid-template-columns: repeat(4, 34px);
  }
}
</style>
