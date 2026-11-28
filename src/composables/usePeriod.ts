import { ref, computed } from 'vue'
import {
  getCurrentPeriodKey,
  formatPeriodLabel,
} from '@/services/expenseService'

export function usePeriod(initialPeriod?: string) {
  const currentPeriod = ref(initialPeriod ?? getCurrentPeriodKey())
  const todayPeriod = getCurrentPeriodKey()

  function setPeriod(period: string) {
    if (period > todayPeriod) return
    currentPeriod.value = period
  }

  const isCurrentPeriod = computed(() => currentPeriod.value === todayPeriod)

  const periodLabel = computed(() => formatPeriodLabel(currentPeriod.value))

  return {
    currentPeriod,
    setPeriod,
    isCurrentPeriod,
    periodLabel,
  }
}
