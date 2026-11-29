<script setup lang="ts">
const props = defineProps<{
  modelValue: string
  today?: string
  ariaLabel?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const WEEK_HEADS = ['一', '二', '三', '四', '五', '六', '日']

const isOpen = ref(false)
const rootRef = ref<HTMLElement | null>(null)
const viewYear = ref(2026)
const viewMonth = ref(11) // 1..12

const syncViewFromValue = (dateStr: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr)
  if (!m) return
  viewYear.value = Number(m[1])
  viewMonth.value = Number(m[2])
}

watch(
  () => props.modelValue,
  (val) => {
    if (val) syncViewFromValue(val)
  },
  { immediate: true }
)

const toggleOpen = () => {
  if (!isOpen.value && props.modelValue) {
    syncViewFromValue(props.modelValue)
  }
  isOpen.value = !isOpen.value
}

const shiftMonth = (delta: number) => {
  let m = viewMonth.value + delta
  let y = viewYear.value
  if (m < 1) {
    m = 12
    y -= 1
  } else if (m > 12) {
    m = 1
    y += 1
  }
  viewYear.value = y
  viewMonth.value = m
}

const formatYmd = (y: number, m: number, d: number) => {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

const calendarCells = computed(() => {
  const y = viewYear.value
  const m = viewMonth.value
  const firstDay = new Date(Date.UTC(y, m - 1, 1))
  const firstIso = firstDay.getUTCDay() === 0 ? 7 : firstDay.getUTCDay() // 1..7
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const prevMonthDays = new Date(Date.UTC(y, m - 1, 0)).getUTCDate()

  const cells: Array<{
    date: string
    day: number
    inMonth: boolean
    isToday: boolean
    isSelected: boolean
  }> = []

  // Leading days from previous month
  const prevY = m === 1 ? y - 1 : y
  const prevM = m === 1 ? 12 : m - 1
  for (let i = firstIso - 1; i > 0; i -= 1) {
    const day = prevMonthDays - i + 1
    const date = formatYmd(prevY, prevM, day)
    cells.push({
      date,
      day,
      inMonth: false,
      isToday: date === props.today,
      isSelected: date === props.modelValue
    })
  }

  // Days in current month
  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = formatYmd(y, m, day)
    cells.push({
      date,
      day,
      inMonth: true,
      isToday: date === props.today,
      isSelected: date === props.modelValue
    })
  }

  // Trailing days to complete 42 cells (6 rows)
  const nextY = m === 12 ? y + 1 : y
  const nextM = m === 12 ? 1 : m + 1
  let nextDay = 1
  while (cells.length < 42) {
    const date = formatYmd(nextY, nextM, nextDay)
    cells.push({
      date,
      day: nextDay,
      inMonth: false,
      isToday: date === props.today,
      isSelected: date === props.modelValue
    })
    nextDay += 1
  }

  return cells
})

const pickDate = (date: string) => {
  emit('update:modelValue', date)
  isOpen.value = false
}

const pickToday = () => {
  if (props.today) {
    pickDate(props.today)
  }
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
  <div ref="rootRef" class="dp-wrap">
    <button
      type="button"
      class="dp-trigger"
      :class="{ 'is-open': isOpen }"
      :aria-expanded="isOpen"
      :aria-label="ariaLabel || '选择日期'"
      @click="toggleOpen"
    >
      <svg
        viewBox="0 0 24 24"
        width="14"
        height="14"
        fill="none"
        stroke="currentColor"
        stroke-width="1.9"
        stroke-linecap="square"
        aria-hidden="true"
      >
        <rect x="3" y="5" width="18" height="16" />
        <path d="M3 10h18" />
        <path d="M8 3v4" />
        <path d="M16 3v4" />
      </svg>
      <span class="dp-value">{{ modelValue || '选择日期' }}</span>
    </button>

    <div v-if="isOpen" class="dp-popover" role="dialog" aria-label="日历选择">
      <div class="dp-header">
        <button type="button" class="dp-nav" aria-label="上个月" @click="shiftMonth(-1)">
          &lt;
        </button>
        <span class="dp-month-label">{{ viewYear }} 年 {{ viewMonth }} 月</span>
        <button type="button" class="dp-nav" aria-label="下个月" @click="shiftMonth(1)">
          &gt;
        </button>
      </div>

      <div class="dp-week-row">
        <span v-for="w in WEEK_HEADS" :key="w" class="dp-week-cell">{{ w }}</span>
      </div>

      <div class="dp-grid">
        <button
          v-for="cell in calendarCells"
          :key="cell.date"
          type="button"
          class="dp-day"
          :class="{
            'is-out': !cell.inMonth,
            'is-today': cell.isToday,
            'is-selected': cell.isSelected
          }"
          @click="pickDate(cell.date)"
        >
          {{ cell.day }}
        </button>
      </div>

      <div v-if="today" class="dp-footer">
        <button type="button" class="dp-today-btn" @click="pickToday">
          跳到今天 ({{ today }})
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dp-wrap {
  position: relative;
  flex-shrink: 0;
}

.dp-trigger {
  height: 28px;
  padding: 0 10px;
  border: 1px solid var(--wb-border);
  border-radius: 0;
  background: var(--wb-surface);
  color: var(--wb-ink);
  display: inline-flex;
  align-items: center;
  gap: 7px;
  user-select: none;
}

.dp-trigger:hover,
.dp-trigger.is-open {
  border-color: var(--wb-accent);
}

.dp-value {
  font-family: var(--wb-font-mono);
  font-size: 12px;
  font-weight: 500;
}

.dp-popover {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  z-index: 45;
  width: 248px;
  padding: 10px;
  background: var(--wb-surface);
  border: 1px solid var(--wb-border-strong);
  border-radius: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dp-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.dp-month-label {
  font-size: 13px;
  font-weight: 700;
  color: var(--wb-ink);
}

.dp-nav {
  width: 26px;
  height: 26px;
  padding: 0;
  border: 1px solid var(--wb-border);
  border-radius: 0;
  background: transparent;
  color: var(--wb-ink);
  font-family: var(--wb-font-mono);
  font-size: 13px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.dp-nav:hover {
  background: var(--wb-hover);
  border-color: var(--wb-border-strong);
}

.dp-week-row,
.dp-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 2px;
}

.dp-week-cell {
  height: 22px;
  font-size: 11px;
  color: var(--wb-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.dp-day {
  height: 28px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 0;
  background: transparent;
  color: var(--wb-ink);
  font-family: var(--wb-font-mono);
  font-size: 12px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.dp-day:hover {
  background: var(--wb-hover);
  border-color: var(--wb-border);
}

.dp-day.is-out {
  color: var(--wb-muted);
  opacity: 0.45;
}

.dp-day.is-today {
  border-color: var(--wb-accent);
  color: var(--wb-accent);
  font-weight: 700;
}

.dp-day.is-selected {
  background: var(--wb-btn-primary-bg);
  border-color: var(--wb-btn-primary-bg);
  color: var(--wb-btn-primary-fg);
  font-weight: 700;
  opacity: 1;
}

.dp-footer {
  padding-top: 6px;
  border-top: 1px solid var(--wb-border);
}

.dp-today-btn {
  width: 100%;
  height: 28px;
  border: 1px solid var(--wb-border);
  border-radius: 0;
  background: var(--wb-surface-subtle);
  color: var(--wb-ink);
  font-size: 12px;
  font-weight: 500;
}

.dp-today-btn:hover {
  border-color: var(--wb-accent);
  color: var(--wb-accent);
}
</style>
