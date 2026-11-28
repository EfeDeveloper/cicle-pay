<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CalendarDate, getLocalTimeZone, today } from '@internationalized/date'
import { CalendarDays } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { getCurrentPeriodKey } from '@/services/expenseService'
import type { DueDayFilter, DueDayMark, DayMarkKind } from '@/lib/dueDayCalendar'

const props = withDefaults(
  defineProps<{
    marks: DueDayMark[]
    mode: 'status' | 'presence'
    hasUndated: boolean
    items?: Array<{ dueDay?: number | null; status?: 'pending' | 'paid' }>
    periodKey?: string
    allowPeriodChange?: boolean
    disabled?: boolean
  }>(),
  {
    items: undefined,
    allowPeriodChange: false,
    disabled: false,
  },
)

const emit = defineEmits<{
  'update:periodKey': [value: string]
}>()

const modelValue = defineModel<DueDayFilter>({ required: true })
const open = ref(false)
const popoverContentRef = ref<HTMLElement | null>(null)

const markByDay = computed(() => {
  const map = new Map<number, DueDayMark>()
  for (const mark of props.marks) map.set(mark.dueDay, mark)
  return map
})

const countsByDay = computed(() => {
  const map = new Map<number, { pending: number; paid: number; total: number }>()
  if (!props.items) return map
  for (const item of props.items) {
    if (
      typeof item.dueDay !== 'number' ||
      !Number.isInteger(item.dueDay) ||
      item.dueDay < 1 ||
      item.dueDay > 31
    ) {
      continue
    }
    const entry = map.get(item.dueDay) ?? { pending: 0, paid: 0, total: 0 }
    entry.total += 1
    if (item.status === 'paid') entry.paid += 1
    else if (item.status === 'pending') entry.pending += 1
    map.set(item.dueDay, entry)
  }
  return map
})

function toPeriodKey(date: { year: number; month: number }): string {
  return `${date.year}-${String(date.month).padStart(2, '0')}`
}

function fromPeriodKey(periodKey: string): CalendarDate {
  const [year, month] = periodKey.split('-').map(Number)
  return new CalendarDate(year, month, 1)
}

const placeholder = ref(
  props.periodKey ? fromPeriodKey(props.periodKey) : today(getLocalTimeZone()),
)

const placeholderBind = computed({
  get: () => placeholder.value as never,
  set: (value: { year: number; month: number; day: number }) => {
    placeholder.value = new CalendarDate(value.year, value.month, value.day)
  },
})

watch(
  () => props.periodKey,
  (key) => {
    if (!key) return
    const next = fromPeriodKey(key)
    if (placeholder.value.year !== next.year || placeholder.value.month !== next.month) {
      placeholder.value = next
    }
  },
)

watch(placeholder, (date) => {
  if (!props.allowPeriodChange) return
  const key = toPeriodKey(date)
  if (key > getCurrentPeriodKey()) {
    placeholder.value = fromPeriodKey(getCurrentPeriodKey())
    return
  }
  if (key !== props.periodKey) emit('update:periodKey', key)
})

function ariaLabelSuffix(day: number): string {
  const mark = markByDay.value.get(day)
  if (!mark) return ''

  if (props.mode === 'presence') {
    return `, ${mark.count} ${mark.count === 1 ? 'plantilla' : 'plantillas'}`
  }

  const counts = countsByDay.value.get(day)
  if (counts) {
    const parts: string[] = []
    if (counts.pending > 0) {
      parts.push(`${counts.pending} ${counts.pending === 1 ? 'pendiente' : 'pendientes'}`)
    }
    if (counts.paid > 0) {
      parts.push(`${counts.paid} ${counts.paid === 1 ? 'pagado' : 'pagados'}`)
    }
    if (parts.length > 0) return `, ${parts.join(', ')}`
  }

  if (mark.kind === 'pending') {
    return `, ${mark.count} ${mark.count === 1 ? 'pendiente' : 'pendientes'}`
  }
  if (mark.kind === 'paid') {
    return `, ${mark.count} ${mark.count === 1 ? 'pagado' : 'pagados'}`
  }
  return `, ${mark.count} gastos (pendientes y pagados)`
}

function syncDayAriaLabels() {
  if (!open.value || !popoverContentRef.value) return
  const activePeriod = toPeriodKey(placeholder.value)
  const buttons = popoverContentRef.value.querySelectorAll<HTMLElement>(
    '[data-slot="calendar-cell-trigger"][data-value]',
  )
  for (const el of buttons) {
    const value = el.getAttribute('data-value')
    if (!value) continue
    if (el.dataset.baseValue !== value || !el.dataset.baseAriaLabel) {
      el.dataset.baseValue = value
      el.dataset.baseAriaLabel = el.getAttribute('aria-label') || ''
    }
    const baseLabel = el.dataset.baseAriaLabel
    if (!baseLabel) continue

    const [yearStr, monthStr, dayStr] = value.split('-')
    if (`${yearStr}-${monthStr}` !== activePeriod) {
      el.setAttribute('aria-label', baseLabel)
      continue
    }
    const suffix = ariaLabelSuffix(Number(dayStr))
    el.setAttribute('aria-label', `${baseLabel}${suffix}`)
  }
}

watch(
  [open, placeholder, () => props.marks, () => props.items, () => props.mode],
  syncDayAriaLabels,
  { flush: 'post', immediate: true },
)

const maxValue = computed(() => {
  if (!props.allowPeriodChange) return undefined
  const now = today(getLocalTimeZone())
  const lastDay = now.calendar.getDaysInMonth(now)
  return now.set({ day: lastDay }) as never
})

const triggerLabel = computed(() => {
  if (modelValue.value === 'none') return 'Sin día de pago'
  if (typeof modelValue.value === 'number') return `Día ${modelValue.value}`
  return 'Filtrar por día de pago'
})

function isDateDisabled(date: { year: number; month: number; day: number }) {
  if (date.year !== placeholder.value.year || date.month !== placeholder.value.month) {
    return true
  }
  if (props.allowPeriodChange && toPeriodKey(date) > getCurrentPeriodKey()) {
    return true
  }
  return !markByDay.value.has(date.day)
}

function markFor(date: { year: number; month: number; day: number }) {
  if (date.year !== placeholder.value.year || date.month !== placeholder.value.month) {
    return undefined
  }
  return markByDay.value.get(date.day)
}

function onSelect(value: { day: number } | undefined) {
  if (!value) {
    modelValue.value = null
    return
  }
  if (!markByDay.value.has(value.day)) return
  modelValue.value = modelValue.value === value.day ? null : value.day
  open.value = false
}

function selectAll() {
  modelValue.value = null
  open.value = false
}

function toggleNone() {
  modelValue.value = modelValue.value === 'none' ? null : 'none'
  open.value = false
}

function kindDots(kind: DayMarkKind): Array<'pending' | 'paid' | 'present'> {
  if (kind === 'mixed') return ['pending', 'paid']
  return [kind]
}
</script>

<template>
  <Popover v-model:open="open">
    <PopoverTrigger as-child>
      <Button
        type="button"
        variant="outline"
        class="min-h-11 w-auto shrink-0 justify-start font-normal"
        :disabled="disabled"
        :aria-expanded="open"
        aria-haspopup="dialog"
        :aria-label="triggerLabel"
      >
        <CalendarDays class="size-4" />
        {{ triggerLabel }}
      </Button>
    </PopoverTrigger>
    <PopoverContent class="w-auto p-0" align="start">
      <div ref="popoverContentRef">
        <Calendar
          locale="es-MX"
          layout="month-and-year"
          v-model:placeholder="placeholderBind"
          :is-date-disabled="isDateDisabled"
          :max-value="maxValue"
          @update:model-value="onSelect"
        >
          <template #day-addon="{ date }">
            <span
              v-if="markFor(date)"
              class="absolute inset-x-0 bottom-0.5 flex justify-center gap-0.5 pointer-events-none"
              aria-hidden="true"
            >
              <span
                v-for="dot in kindDots(markFor(date)!.kind)"
                :key="dot"
                class="size-1.5 rounded-full"
                :class="{
                  'bg-amber-500': dot === 'pending',
                  'bg-emerald-500': dot === 'paid',
                  'bg-brand': dot === 'present',
                }"
              />
            </span>
          </template>
        </Calendar>
      </div>
      <div
        v-if="mode === 'status'"
        class="flex items-center gap-3 border-t border-border/70 px-3 py-2 text-xs text-neutral-600 dark:text-neutral-400"
      >
        <span class="inline-flex items-center gap-1.5">
          <span class="size-2 rounded-full bg-amber-500" aria-hidden="true" />
          Pendiente
        </span>
        <span class="inline-flex items-center gap-1.5">
          <span class="size-2 rounded-full bg-emerald-500" aria-hidden="true" />
          Pagado
        </span>
      </div>
      <div class="flex flex-wrap gap-2 border-t border-border/70 px-3 py-2">
        <Button type="button" size="sm" variant="outline" class="min-h-11" @click="selectAll">
          Todos
        </Button>
        <Button
          v-if="hasUndated"
          type="button"
          size="sm"
          :variant="modelValue === 'none' ? 'secondary' : 'outline'"
          class="min-h-11"
          @click="toggleNone"
        >
          Sin día
        </Button>
      </div>
    </PopoverContent>
  </Popover>
</template>
