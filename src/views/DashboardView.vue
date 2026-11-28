<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useExpenseStore } from '@/stores/expenseStore'
import { useTemplateStore } from '@/stores/templateStore'
import { useBudgetStore } from '@/stores/budgetStore'
import {
  getCurrentPeriodKey,
  formatPeriodLabel,
  getRecentPeriodsHistory,
  type PeriodHistoryPoint,
} from '@/services/expenseService'
import { buildCategorySpend } from '@/lib/categorySpend'
import HeroSpendCard from '@/components/dashboard/HeroSpendCard.vue'
import CategoryBudgetCard from '@/components/dashboard/CategoryBudgetCard.vue'
import BudgetFormSheet from '@/components/dashboard/BudgetFormSheet.vue'
import UpcomingExpenseCard from '@/components/expenses/UpcomingExpenseCard.vue'
import ManualExpenseFormSheet from '@/components/expenses/ManualExpenseFormSheet.vue'
import ReceiptScannerDialog from '@/components/expenses/ReceiptScannerDialog.vue'
import RecordDetailSheet from '@/components/records/RecordDetailSheet.vue'
import { toExpenseDetail, type RecordDetail } from '@/lib/recordDetail'
import type { CreateManualExpenseInput, MonthlyExpense } from '@/types/expense'
import type { BudgetFormDefaults } from '@/stores/budgetStore'
import type { SaveBudgetInput } from '@/types/budget'
import { Skeleton } from '@/components/ui/skeleton'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { toast } from 'vue-sonner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  AlertCircle,
  ChevronDown,
  Clock,
  PackageOpen,
  Plus,
  RefreshCw,
  Smile,
  Sparkles,
} from '@lucide/vue'

const PaymentCompletionCard = defineAsyncComponent(
  () => import('@/components/dashboard/PaymentCompletionCard.vue'),
)
const PaymentStatusOverviewCard = defineAsyncComponent(
  () => import('@/components/dashboard/PaymentStatusOverviewCard.vue'),
)

const store = useExpenseStore()
const templateStore = useTemplateStore()
const budgetStore = useBudgetStore()
const period = getCurrentPeriodKey()
const periodLabel = formatPeriodLabel(period)
const ready = ref(false)
const loadError = ref<string | null>(null)
const detailOpen = ref(false)
const detailRecord = ref<RecordDetail | null>(null)
const sheetOpen = ref(false)
const deleteDialogOpen = ref(false)
const manualExpenseSheetOpen = ref(false)
const manualExpenseSaving = ref(false)
const scannerDialogOpen = ref(false)
const scannedInitialData = ref<Partial<CreateManualExpenseInput> | null>(null)
const historyPoints = ref<PeriodHistoryPoint[]>([])
const initMonthSubmitting = ref(false)
const initMonthLockedUntil = ref(0)

function openManualExpenseSheet() {
  scannedInitialData.value = null
  manualExpenseSheetOpen.value = true
}

function handleScannedExpense(payload: CreateManualExpenseInput) {
  scannedInitialData.value = payload
  manualExpenseSheetOpen.value = true
  toast.success('Datos extraídos del comprobante')
}

function handleFallbackManual() {
  openManualExpenseSheet()
}

async function handleManualExpenseSaved(payload: CreateManualExpenseInput) {
  if (manualExpenseSaving.value) return

  manualExpenseSaving.value = true
  try {
    await store.addManualExpense(payload)
    manualExpenseSheetOpen.value = false
    scannedInitialData.value = null
    syncCurrentPeriodHistory()
  } catch {
    // El store ya muestra el toast de error
  } finally {
    manualExpenseSaving.value = false
  }
}

const formDefaults = ref<BudgetFormDefaults>({
  totalAmount: null,
  categories: null,
  prefilledFromPrevious: false,
  hasExistingBudget: false,
})

function openExpenseDetail(expense: MonthlyExpense) {
  detailRecord.value = toExpenseDetail(expense)
  detailOpen.value = true
}

function syncCurrentPeriodHistory() {
  const idx = historyPoints.value.findIndex((p) => p.periodKey === period)
  if (idx === -1) return

  const { paidAmount, totalAmount, paidCount, totalCount } = store.summary
  const heightPercent = totalAmount > 0 ? Math.round((paidAmount / totalAmount) * 100) : 0
  const next = [...historyPoints.value]
  next[idx] = {
    ...next[idx],
    paidAmount,
    totalAmount,
    paidCount,
    totalCount,
    heightPercent,
  }
  historyPoints.value = next
}

async function loadDashboard() {
  ready.value = false
  loadError.value = null
  try {
    const [, , , history] = await Promise.all([
      store.fetchExpenses(period),
      templateStore.fetchTemplates().catch(() => undefined),
      budgetStore.fetchBudget(period).catch(() => undefined),
      getRecentPeriodsHistory(period, 6).catch(() => []),
    ])
    historyPoints.value = history || []
  } catch {
    loadError.value = 'No se pudieron cargar los gastos de este mes. Verifica tu conexión e intenta nuevamente.'
  } finally {
    ready.value = true
  }
}

onMounted(loadDashboard)

async function handleToggle(id: string, status: 'pending' | 'paid') {
  try {
    await store.toggleStatus(id, status)
    syncCurrentPeriodHistory()
  } catch {
    // El store revierte el cambio optimista y notifica el error
  }
}

async function handleInitMonth() {
  const now = Date.now()
  if (now < initMonthLockedUntil.value) return
  if (initMonthSubmitting.value || store.isGeneratingForPeriod) return

  initMonthLockedUntil.value = now + 800
  initMonthSubmitting.value = true
  try {
    if (templateStore.templates.length === 0) {
      toast.warning('No tienes plantillas creadas. Ve a Plantillas para crear la base de tus gastos mensuales.')
      return
    }

    const result = await store.generateForPeriod(period)

    if (result.created === 0 && result.skipped === 0) {
      toast.info('No hay plantillas activas. Crea o activa una plantilla para iniciar el mes.')
      return
    }

    if (result.created === 0 && result.skipped > 0) {
      toast.warning('Este mes ya estaba iniciado.')
      return
    }

    syncCurrentPeriodHistory()
  } catch {
    // El store ya muestra el toast de error
  } finally {
    initMonthSubmitting.value = false
  }
}

async function openBudgetSheet() {
  try {
    formDefaults.value = await budgetStore.loadFormDefaults(period)
  } catch {
    formDefaults.value = {
      totalAmount: null,
      categories: null,
      prefilledFromPrevious: false,
      hasExistingBudget: false,
    }
  }
  sheetOpen.value = true
}

async function handleSaveBudget(payload: SaveBudgetInput) {
  try {
    await budgetStore.saveBudget(period, payload)
    sheetOpen.value = false
  } catch {
    // Toast del store; el sheet permanece abierto
  }
}

async function executeDeleteBudget() {
  try {
    await budgetStore.deleteBudget(period)
    deleteDialogOpen.value = false
    sheetOpen.value = false
  } catch {
    deleteDialogOpen.value = false
  }
}

const progressValue = computed(() => {
  if (store.summary.totalCount === 0) return 0
  return Math.round((store.summary.paidCount / store.summary.totalCount) * 100)
})

const categorySpend = computed(() =>
  buildCategorySpend(store.expenses, budgetStore.budget?.categories),
)

// Fixed (from templates) vs Variable (manual/extras) pending spend breakdown
const fixedPendingAmount = computed(() => {
  return store.pendingExpenses
    .filter((e) => e.source === 'template' || (e.templateId !== null && e.templateId !== undefined))
    .reduce((sum, e) => sum + e.amount, 0)
})

const variablePendingAmount = computed(() => {
  return store.pendingExpenses
    .filter((e) => e.source === 'manual' || !e.templateId)
    .reduce((sum, e) => sum + e.amount, 0)
})

const showInitMonthAction = computed(
  () => ready.value && store.expenses.length > 0 && !store.hasMonthInitializedFromTemplates,
)
</script>

<template>
  <div class="space-y-6 mx-auto p-4 md:p-8 max-w-6xl">
    <!-- Top Header: PERIODO ACTUAL / Agosto 2026 -->
    <div class="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
      <div>
        <p class="font-medium text-neutral-600 dark:text-neutral-400 text-xs uppercase tracking-wider">
          PERIODO ACTUAL
        </p>
        <h1 class="font-bold text-neutral-900 dark:text-neutral-50 text-2xl md:text-3xl capitalize tracking-tight mt-0.5">
          {{ periodLabel }}
        </h1>
      </div>

      <Button
        v-if="showInitMonthAction"
        :disabled="store.loading || store.isGeneratingForPeriod || initMonthSubmitting"
        class="rounded-full px-5 bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200 self-start sm:self-auto"
        @click="handleInitMonth"
      >
        <RefreshCw class="size-4" aria-hidden="true" />
        Iniciar mes
      </Button>
    </div>

    <!-- Loading Skeleton -->
    <div v-if="!ready" class="space-y-5">
      <div class="gap-5 grid lg:grid-cols-12">
        <Skeleton class="lg:col-span-7 xl:col-span-8 rounded-3xl h-64" />
        <Skeleton class="lg:col-span-5 xl:col-span-4 rounded-3xl h-64" />
      </div>
      <div class="gap-5 grid lg:grid-cols-12">
        <Skeleton class="lg:col-span-7 xl:col-span-8 rounded-3xl h-48" />
        <Skeleton class="lg:col-span-5 xl:col-span-4 rounded-3xl h-48" />
      </div>
    </div>

    <!-- Main Content -->
    <div v-else class="space-y-6">
      <!-- Error state when initial fetch fails -->
      <template v-if="loadError">
        <Card class="shadow-card mx-auto max-w-xl border border-border rounded-3xl">
          <CardContent class="flex flex-col items-center gap-4 py-12">
            <div class="flex justify-center items-center bg-rose-50 dark:bg-rose-950/40 rounded-full size-14 text-rose-600 dark:text-rose-400">
              <AlertCircle class="size-7" aria-hidden="true" />
            </div>
            <div class="text-center">
              <h2 class="font-semibold text-foreground text-base">Error al cargar el dashboard</h2>
              <p class="mx-auto mt-1 max-w-[36ch] text-neutral-600 dark:text-neutral-400 text-sm">
                {{ loadError }}
              </p>
            </div>
            <Button
              class="rounded-full px-5 bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200"
              @click="loadDashboard"
            >
              <RefreshCw class="size-4" aria-hidden="true" />
              Reintentar
            </Button>
          </CardContent>
        </Card>
      </template>

      <!-- Empty state when month has no expenses -->
      <template v-else-if="store.expenses.length === 0">
        <Card class="shadow-card mx-auto max-w-xl border border-border rounded-3xl">
          <CardContent class="flex flex-col items-center gap-5 py-12 px-6">
            <div class="flex justify-center items-center bg-brand-soft rounded-full size-14 text-brand">
              <PackageOpen class="size-7" aria-hidden="true" />
            </div>
            <div class="text-center space-y-2">
              <h2 class="font-semibold text-foreground text-base">Sin gastos este mes</h2>
              <p class="mx-auto max-w-[36ch] text-neutral-600 dark:text-neutral-400 text-sm">
                Organiza tu mes en dos pasos:
              </p>
              <ol class="mx-auto max-w-[34ch] space-y-1 text-left text-neutral-600 dark:text-neutral-400 text-sm">
                <li>
                  <span class="font-medium text-foreground">1. Configura tus plantillas</span> con tus gastos recurrentes.
                </li>
                <li>
                  <span class="font-medium text-foreground">2. Inicia el mes</span> o agrega un gasto manual.
                </li>
              </ol>
            </div>
            <div class="flex flex-col items-center gap-2.5 w-full">
              <div class="flex flex-wrap items-center justify-center gap-2.5">
                <DropdownMenu>
                  <DropdownMenuTrigger as-child>
                    <Button
                      class="rounded-full px-5 min-h-11 gap-1.5 bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200"
                      :disabled="manualExpenseSaving"
                    >
                      <Plus class="size-4" aria-hidden="true" />
                      <span>Agregar gasto</span>
                      <ChevronDown class="size-3.5 opacity-75" aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="center" class="w-56">
                    <DropdownMenuItem class="cursor-pointer gap-2" @click="openManualExpenseSheet">
                      <Plus class="w-4 h-4 text-muted-foreground" aria-hidden="true" />
                      <span>Ingreso manual</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem class="cursor-pointer gap-2" @click="scannerDialogOpen = true">
                      <Sparkles class="w-4 h-4 text-brand" aria-hidden="true" />
                      <span>Escanear comprobante (IA)</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                <Button
                  variant="outline"
                  @click="handleInitMonth"
                  :disabled="store.loading || store.isGeneratingForPeriod || initMonthSubmitting"
                  class="rounded-full px-5 min-h-11"
                >
                  <RefreshCw class="size-4" aria-hidden="true" />
                  Iniciar mes
                </Button>
              </div>
              <RouterLink
                to="/templates"
                class="inline-flex items-center min-h-11 px-3 text-neutral-600 dark:text-neutral-400 hover:text-foreground text-xs font-medium transition-colors"
              >
                Ir a Plantillas →
              </RouterLink>
            </div>
          </CardContent>
        </Card>
      </template>

      <!-- Dashboard Layout: Pure CSS Grid hierarchy -->
      <template v-else>
        <!-- UPPER BLOCK: Left and Right Columns in pure CSS -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <!-- LEFT COLUMN: Dictates the height naturally -->
          <div class="lg:col-span-7 xl:col-span-8 flex flex-col gap-5">
            <!-- Hero Spend Card -->
            <HeroSpendCard
              :spent="store.summary.totalAmount"
              :cap="budgetStore.budget?.totalAmount ?? null"
              @open-budget="openBudgetSheet"
            />

            <!-- Secondary bento grid: Pagos Completados & Estado General de Pagos -->
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-5">
              <PaymentCompletionCard
                :paid-amount="store.summary.paidAmount"
                :total-count="store.summary.totalCount"
                :completion-rate="progressValue"
                :history="historyPoints"
                class="h-full"
              />

              <PaymentStatusOverviewCard
                :paid-amount="store.summary.paidAmount"
                :pending-amount="store.summary.pendingAmount"
                :fixed-pending-amount="fixedPendingAmount"
                :variable-pending-amount="variablePendingAmount"
                :pending-count="store.summary.pendingCount"
                class="h-full"
              />
            </div>
          </div>

          <!-- RIGHT COLUMN: Stretches to left column height in pure CSS without JS -->
          <div class="lg:col-span-5 xl:col-span-4 self-stretch flex flex-col min-h-0">
            <Card
              class="h-full flex flex-col min-h-0 bg-neutral-900 dark:bg-neutral-950 shadow-elevated border-0 rounded-2xl md:rounded-3xl text-neutral-50 overflow-hidden"
            >
              <CardContent class="p-5 md:p-6 flex flex-col h-full min-h-0 gap-2.5">
                <div class="shrink-0">
                  <h2 class="font-bold text-base md:text-lg text-white">
                    Gastos mensuales por categoría
                  </h2>
                  <p class="text-white/75 text-xs mt-0.5">
                    Así se reparte el gasto este mes.
                  </p>
                </div>

                <!-- Responsive Scroll Area: Natural flow on mobile, full-height absolute containment on desktop -->
                <div class="relative lg:flex-1 min-h-0 max-h-72 lg:max-h-none overflow-hidden">
                  <div class="overflow-y-auto lg:absolute lg:inset-0 max-h-72 lg:max-h-none pr-1.5 space-y-1 scrollbar-thin">
                    <CategoryBudgetCard
                      v-for="row in categorySpend"
                      :key="row.category"
                      :category="row.category"
                      :spent="row.spent"
                      :count="row.count"
                      :allocated="row.allocated"
                    />
                  </div>
                </div>

                <RouterLink
                  to="/pending"
                  class="shrink-0 pt-2.5 border-t border-white/10 text-white/75 hover:text-white text-xs transition-colors block text-right font-medium"
                >
                  Ver todos los gastos →
                </RouterLink>
              </CardContent>
            </Card>
          </div>
        </div>

        <!-- LOWER BLOCK: Próximos por pagar -->
        <div class="flex flex-col space-y-3 pt-2">
          <div class="flex items-center justify-between">
            <h2 class="flex items-center gap-2 font-medium text-neutral-800 dark:text-neutral-200 text-sm">
              <Clock class="size-4 text-neutral-600 dark:text-neutral-400" aria-hidden="true" />
              <span>Próximos por pagar</span>
            </h2>
            <RouterLink
              v-if="store.pendingExpenses.length > 0"
              to="/pending"
              class="text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 text-xs transition-colors"
            >
              Ver pendientes ({{ store.pendingExpenses.length }}) →
            </RouterLink>
          </div>

          <!-- List of pending expenses -->
          <div v-if="store.pendingExpenses.length > 0" class="space-y-2.5">
            <UpcomingExpenseCard
              v-for="expense in store.pendingExpenses.slice(0, 4)"
              :key="expense.id"
              :expense="expense"
              @toggle="handleToggle"
              @view="openExpenseDetail(expense)"
            />
          </div>

          <!-- Empty state: All expenses paid -->
          <div
            v-else
            class="flex flex-col items-center justify-center min-h-44 py-10 px-6 bg-card border border-border rounded-2xl md:rounded-3xl shadow-card gap-4 text-center"
          >
            <div class="flex justify-center items-center bg-emerald-50 dark:bg-emerald-950/40 rounded-full size-18 md:size-20 text-emerald-600 dark:text-emerald-400 shadow-xs">
              <Smile class="size-10 md:size-11 stroke-[1.75]" aria-hidden="true" />
            </div>
            <div class="space-y-1">
              <p class="font-bold text-foreground text-base md:text-lg">¡Estás al día!</p>
              <p class="text-neutral-600 dark:text-neutral-400 text-xs md:text-sm">Todos tus gastos de este mes están pagados 🎉</p>
            </div>
          </div>

          <p
            v-if="store.pendingExpenses.length > 4"
            class="py-2 text-neutral-600 dark:text-neutral-400 text-xs text-center"
          >
            +{{ store.pendingExpenses.length - 4 }} gastos más en la sección Gastos
          </p>
        </div>
      </template>
    </div>

    <!-- Budget Form Sheet -->
    <BudgetFormSheet
      :open="sheetOpen"
      :period-label="periodLabel"
      :has-existing-budget="formDefaults.hasExistingBudget"
      :initial-total="formDefaults.totalAmount"
      :initial-categories="formDefaults.categories"
      :prefilled-from-previous="formDefaults.prefilledFromPrevious"
      :saving="budgetStore.saving"
      @close="sheetOpen = false"
      @saved="handleSaveBudget"
      @request-delete="deleteDialogOpen = true"
    />

    <!-- Delete Budget Confirmation Dialog -->
    <AlertDialog :open="deleteDialogOpen" @update:open="deleteDialogOpen = $event">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Quitar presupuesto?</AlertDialogTitle>
          <AlertDialogDescription>
            Se elimina el tope y los cupos de {{ periodLabel }}. Tus gastos no se modifican.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel @click="deleteDialogOpen = false">Cancelar</AlertDialogCancel>
          <AlertDialogAction
            class="bg-destructive text-white hover:bg-destructive/90"
            :disabled="budgetStore.saving"
            @click="executeDeleteBudget"
          >
            Quitar presupuesto
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <!-- Manual Expense Form Sheet -->
    <ManualExpenseFormSheet
      :open="manualExpenseSheetOpen"
      :saving="manualExpenseSaving"
      :period-key="period"
      :initial-data="scannedInitialData"
      @close="manualExpenseSheetOpen = false; scannedInitialData = null"
      @saved="handleManualExpenseSaved"
    />

    <!-- Receipt Scanner Dialog -->
    <ReceiptScannerDialog
      v-model:open="scannerDialogOpen"
      :period-key="period"
      @extracted="handleScannedExpense"
      @fallback-manual="handleFallbackManual"
    />

    <!-- Expense Detail Sheet -->
    <RecordDetailSheet
      :open="detailOpen"
      :record="detailRecord"
      @close="detailOpen = false"
    />

  </div>
</template>
