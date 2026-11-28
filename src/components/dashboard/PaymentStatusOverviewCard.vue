<script setup lang="ts">
import { computed } from 'vue'
import { Card, CardContent } from '@/components/ui/card'
import { ChartContainer, type ChartConfig } from '@/components/ui/chart'
import { VisSingleContainer, VisDonut } from '@unovis/vue'
import { formatCurrency } from '@/services/expenseService'
import { FileText, Percent } from '@lucide/vue'

const props = defineProps<{
  paidAmount: number
  pendingAmount: number
  fixedPendingAmount: number
  variablePendingAmount: number
  pendingCount: number
}>()

const total = computed(() => props.paidAmount + props.pendingAmount)

const donutConfig: ChartConfig = {
  paid: {
    label: 'Pagado',
    color: 'var(--color-emerald-700, #047857)',
  },
  pending: {
    label: 'Pendiente',
    color: 'var(--color-rose-500, #f43f5e)',
  },
}

const donutData = computed(() => {
  if (total.value <= 0) return []
  return [
    { key: 'paid', amount: props.paidAmount, color: 'var(--color-emerald-700, #047857)' },
    { key: 'pending', amount: props.pendingAmount, color: 'var(--color-rose-500, #f43f5e)' },
  ]
})
</script>

<template>
  <Card class="bg-card border border-border shadow-card rounded-2xl md:rounded-3xl overflow-hidden h-full flex flex-col justify-between">
    <CardContent class="p-5 md:p-6 flex flex-col justify-between h-full space-y-4">
      <h2 class="font-medium text-neutral-600 dark:text-neutral-400 text-xs uppercase tracking-wider">
        ESTADO GENERAL DE PAGOS
      </h2>

      <!-- Donut Chart or Clean Empty State -->
      <div v-if="total <= 0" class="flex flex-col items-center justify-center py-3 text-center">
        <div
          class="size-24 rounded-full border-[14px] border-muted"
          aria-hidden="true"
        />
        <p class="mt-3 text-xs text-neutral-600 dark:text-neutral-400">
          Sin movimientos este mes
        </p>
      </div>

      <div v-else class="flex flex-col items-center justify-center">
        <ChartContainer :config="donutConfig" class="size-24">
          <VisSingleContainer :data="donutData" class="size-full">
            <VisDonut
              :value="(d: any) => d.amount"
              :color="(d: any) => d.color"
              :arc-width="14"
            />
          </VisSingleContainer>
        </ChartContainer>

        <div class="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 mt-3 text-xs text-neutral-600 dark:text-neutral-400">
          <span class="inline-flex items-center gap-1.5">
            <span class="size-2 bg-emerald-700 dark:bg-emerald-600 rounded-xs shrink-0" aria-hidden="true" />
            <span class="tabular-nums">{{ formatCurrency(paidAmount) }} Pagado</span>
          </span>
          <span class="inline-flex items-center gap-1.5">
            <span class="size-2 bg-rose-500 rounded-xs shrink-0" aria-hidden="true" />
            <span class="tabular-nums">{{ formatCurrency(pendingAmount) }} Pendiente</span>
          </span>
        </div>
      </div>

      <!-- Detalle de Pendientes -->
      <div class="border-t border-border/40 pt-3 space-y-1.5">
        <div class="flex items-center justify-between gap-2">
          <h3 class="font-semibold text-foreground text-xs">
            Detalle de Pendientes
          </h3>
          <span class="text-xs text-neutral-600 dark:text-neutral-400 tabular-nums">
            {{ pendingCount }} {{ pendingCount === 1 ? 'restante' : 'restantes' }}
          </span>
        </div>

        <div class="space-y-1 text-xs">
          <div class="flex items-center justify-between gap-2 text-neutral-600 dark:text-neutral-400">
            <span class="inline-flex items-center gap-1.5 text-xs">
              <FileText class="size-3.5 text-neutral-600 dark:text-neutral-400 shrink-0" aria-hidden="true" />
              Gastos Fijos
            </span>
            <span class="font-medium text-foreground tabular-nums text-xs">
              {{ formatCurrency(fixedPendingAmount) }}
            </span>
          </div>

          <div class="flex items-center justify-between gap-2 text-neutral-600 dark:text-neutral-400">
            <span class="inline-flex items-center gap-1.5 text-xs">
              <Percent class="size-3.5 text-neutral-600 dark:text-neutral-400 shrink-0" aria-hidden="true" />
              Gastos Variables
            </span>
            <span class="font-medium text-foreground tabular-nums text-xs">
              {{ formatCurrency(variablePendingAmount) }}
            </span>
          </div>
        </div>
      </div>
    </CardContent>
  </Card>
</template>
