<script setup lang="ts">
import { computed } from 'vue'
import type { MonthlyExpense } from '@/types/expense'
import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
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
  <div
    class="flex items-center gap-2 bg-card hover:bg-accent/30 shadow-card px-2.5 py-2.5 border border-border/70 rounded-2xl transition-colors"
    :class="{ 'bg-muted/30': expense.status === 'paid' }"
  >
    <label
      class="flex justify-center items-center size-11 shrink-0 cursor-pointer rounded-xl hover:bg-accent/50 transition-colors"
      :for="`expense-${expense.id}`"
    >
      <Checkbox
        :id="`expense-${expense.id}`"
        :model-value="expense.status === 'paid'"
        :aria-label="`Marcar ${expense.name} como ${expense.status === 'paid' ? 'pendiente' : 'pagado'}`"
        @update:model-value="handleToggle"
      />
    </label>

    <button
      type="button"
      class="flex flex-1 items-center gap-3 min-w-0 min-h-11 text-left rounded-xl px-1.5 py-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 cursor-pointer"
      :aria-label="`Ver detalle de ${expense.name}`"
      @click="emit('view')"
    >
      <div class="flex justify-center items-center bg-brand-soft rounded-xl size-10 shrink-0">
        <component :is="icon" class="size-4 text-brand" />
      </div>

      <div class="flex-1 min-w-0">
        <p
          class="font-medium text-sm truncate leading-tight"
          :class="
            cn({
              'line-through text-neutral-600 dark:text-neutral-400': expense.status === 'paid',
              'text-foreground': expense.status === 'pending',
            })
          "
        >
          {{ expense.name }}
        </p>
        <div class="flex flex-wrap items-center gap-1.5 mt-0.5">
          <p class="text-neutral-600 dark:text-neutral-400 text-xs">{{ expense.category }}</p>
          <p v-if="expense.dueDay" class="text-neutral-600 dark:text-neutral-400 text-xs">
            · Día {{ expense.dueDay }}
          </p>
          <Badge
            v-if="expense.source === 'manual'"
            variant="secondary"
            class="px-2 py-0.5 text-xs"
          >
            Adicional
          </Badge>
          <Badge
            v-if="hasDescription(expense.description)"
            variant="secondary"
            class="px-2 py-0.5 text-xs"
          >
            Nota
          </Badge>
        </div>
      </div>

      <div class="flex flex-col items-end gap-1 shrink-0">
        <span
          class="font-semibold tabular-nums text-sm"
          :class="
            expense.status === 'paid'
              ? 'text-neutral-600 dark:text-neutral-400 line-through'
              : 'text-foreground'
          "
        >
          {{ formatCurrency(expense.amount) }}
        </span>
        <Badge
          variant="outline"
          class="px-2 py-0.5 text-xs"
          :class="expense.status === 'paid' ? 'badge-paid' : 'badge-pending'"
        >
          {{ expense.status === 'paid' ? 'Pagado' : 'Pendiente' }}
        </Badge>
      </div>
    </button>
  </div>
</template>
