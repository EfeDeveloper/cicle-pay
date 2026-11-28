<script setup lang="ts">
import { computed } from 'vue'
import type { MonthlyExpense } from '@/types/expense'
import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@/components/ui/badge'
import { formatCurrency } from '@/services/expenseService'
import { getCategoryIcon } from '@/lib/categoryVisuals'
import { hasDescription } from '@/lib/recordDetail'

const props = defineProps<{
  expense: MonthlyExpense
}>()

const emit = defineEmits<{
  toggle: [id: string, status: 'pending' | 'paid']
  view: []
}>()

const icon = computed(() => getCategoryIcon(props.expense.category))

function handleToggle() {
  const newStatus = props.expense.status === 'paid' ? 'pending' : 'paid'
  emit('toggle', props.expense.id, newStatus)
}
</script>

<template>
  <div class="flex items-center gap-2 bg-card hover:bg-muted/50 shadow-card px-3 py-2.5 border border-border/70 rounded-2xl transition-colors">
    <label
      class="flex justify-center items-center size-11 shrink-0 cursor-pointer"
      :for="`upcoming-${expense.id}`"
    >
      <Checkbox
        :id="`upcoming-${expense.id}`"
        :model-value="expense.status === 'paid'"
        :aria-label="`Marcar ${expense.name} como ${expense.status === 'paid' ? 'pendiente' : 'pagado'}`"
        class="size-5 rounded-md border-input data-[state=checked]:bg-emerald-700 data-[state=checked]:border-emerald-700"
        @update:model-value="handleToggle"
      />
    </label>

    <button
      type="button"
      class="flex flex-1 items-center gap-3 min-w-0 text-left rounded-xl py-0.5 px-1 cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      :aria-label="`Ver detalle de ${expense.name}`"
      @click="emit('view')"
    >
      <div class="flex justify-center items-center bg-brand-soft text-brand rounded-xl size-10 shrink-0">
        <component :is="icon" class="size-4.5" aria-hidden="true" />
      </div>

      <div class="flex-1 min-w-0">
        <p class="font-medium text-sm truncate text-foreground leading-tight">{{ expense.name }}</p>
        <div class="flex flex-wrap items-center gap-1.5 mt-0.5">
          <span class="text-neutral-600 dark:text-neutral-400 text-xs">{{ expense.category }}</span>
          <span
            v-if="expense.dueDay"
            class="bg-muted px-2 py-0.5 rounded-full text-xs text-neutral-600 dark:text-neutral-400"
          >
            Vence día {{ expense.dueDay }}
          </span>
          <Badge
            v-if="hasDescription(expense.description)"
            variant="secondary"
            class="bg-muted text-neutral-600 dark:text-neutral-300 font-normal px-1.5 py-0 h-5 text-xs rounded-xs border-0"
          >
            Nota
          </Badge>
        </div>
      </div>

      <div class="flex flex-col items-end gap-1 shrink-0">
        <p class="font-bold tabular-nums text-sm tracking-tight text-foreground">
          {{ formatCurrency(expense.amount) }}
        </p>
        <Badge
          variant="outline"
          class="badge-pending px-2 py-0 h-5 text-xs rounded-full font-medium"
        >
          Pendiente
        </Badge>
      </div>
    </button>
  </div>
</template>
