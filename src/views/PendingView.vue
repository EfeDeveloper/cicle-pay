<script setup lang="ts">
import { watch, computed, ref, onMounted } from 'vue'
import { useExpenseStore } from '@/stores/expenseStore'
import { useTemplateStore } from '@/stores/templateStore'
import { usePeriod } from '@/composables/usePeriod'
import type { CreateManualExpenseInput, MonthlyExpense } from '@/types/expense'
import ExpenseListItem from '@/components/expenses/ExpenseListItem.vue'
import ManualExpenseFormSheet from '@/components/expenses/ManualExpenseFormSheet.vue'
import ReceiptScannerDialog from '@/components/expenses/ReceiptScannerDialog.vue'
import DueDayCalendar from '@/components/lists/DueDayCalendar.vue'
import ListSearchBar from '@/components/lists/ListSearchBar.vue'
import RecordDetailSheet from '@/components/records/RecordDetailSheet.vue'
import { expenseQueryFields, filterByQuery } from '@/lib/filterByQuery'
import {
  buildDueDayMarks,
  filterByDueDay,
  type DueDayFilter,
} from '@/lib/dueDayCalendar'
import { toExpenseDetail, type RecordDetail } from '@/lib/recordDetail'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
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
  AlertCircle,
  CheckCircle2,
  PackageOpen,
  InboxIcon,
  Plus,
  RefreshCw,
  Search,
  ChevronDown,
  Sparkles,
} from '@lucide/vue'

const store = useExpenseStore()
const templateStore = useTemplateStore()
const { currentPeriod, setPeriod, periodLabel } = usePeriod()
const ready = ref(false)
const loadError = ref<string | null>(null)
const manualExpenseSheetOpen = ref(false)
const manualExpenseSaving = ref(false)
const scannerDialogOpen = ref(false)
const scannedInitialData = ref<Partial<CreateManualExpenseInput> | null>(null)
const searchQuery = ref('')
const dueDayFilter = ref<DueDayFilter>(null)
const detailOpen = ref(false)
const detailRecord = ref<RecordDetail | null>(null)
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

function openExpenseDetail(expense: MonthlyExpense) {
  detailRecord.value = toExpenseDetail(expense)
  detailOpen.value = true
}

async function loadExpenses(period: string) {
  loadError.value = null
  try {
    await store.fetchExpenses(period)
  } catch {
    loadError.value =
      'No se pudieron cargar los gastos de este período. Verifica tu conexión e intenta nuevamente.'
  } finally {
    ready.value = true
  }
}

watch(
  currentPeriod,
  async (period) => {
    dueDayFilter.value = null
    await loadExpenses(period)
  },
  { immediate: true },
)

onMounted(() => {
  templateStore.fetchTemplates().catch(() => undefined)
})

async function handleToggle(id: string, status: 'pending' | 'paid') {
  try {
    await store.toggleStatus(id, status)
  } catch {
    // El store revierte el cambio optimista y notifica el error
  }
}

async function handleManualExpenseSaved(payload: CreateManualExpenseInput) {
  if (manualExpenseSaving.value) return

  manualExpenseSaving.value = true
  try {
    await store.addManualExpense(payload)
    manualExpenseSheetOpen.value = false
  } catch {
    // El store muestra el toast de error; el formulario permanece abierto
  } finally {
    manualExpenseSaving.value = false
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
      toast.warning(
        'No tienes plantillas creadas. Ve a Plantillas para crear la base de tus gastos mensuales.',
      )
      return
    }

    const result = await store.generateForPeriod(currentPeriod.value)

    if (result.created === 0 && result.skipped === 0) {
      toast.info('No hay plantillas activas. Crea o activa una plantilla para iniciar el mes.')
      return
    }

    if (result.created === 0 && result.skipped > 0) {
      toast.warning('Este mes ya estaba iniciado.')
    }
  } catch {
    // El store ya muestra el toast de error
  } finally {
    initMonthSubmitting.value = false
  }
}

const activeTab = ref<'all' | 'pending' | 'paid'>('all')

const isSearchActive = computed(() => searchQuery.value.trim().length > 0)
const isFilterActive = computed(() => isSearchActive.value || dueDayFilter.value !== null)
const showInitMonthAction = computed(
  () =>
    ready.value &&
    !loadError.value &&
    store.expenses.length > 0 &&
    !store.hasMonthInitializedFromTemplates,
)

const queriedExpenses = computed(() =>
  filterByQuery(store.expenses, searchQuery.value, expenseQueryFields),
)
const queriedPending = computed(() =>
  filterByQuery(store.pendingExpenses, searchQuery.value, expenseQueryFields),
)
const queriedPaid = computed(() =>
  filterByQuery(store.paidExpenses, searchQuery.value, expenseQueryFields),
)

const queriedForMarks = computed(() => {
  if (activeTab.value === 'pending') return queriedPending.value
  if (activeTab.value === 'paid') return queriedPaid.value
  return queriedExpenses.value
})

const dueDayMarks = computed(() => buildDueDayMarks(queriedForMarks.value, 'status'))
const hasUndated = computed(() => queriedForMarks.value.some((item) => item.dueDay == null))

const visibleExpenses = computed(() => filterByDueDay(queriedExpenses.value, dueDayFilter.value))
const visiblePending = computed(() => filterByDueDay(queriedPending.value, dueDayFilter.value))
const visiblePaid = computed(() => filterByDueDay(queriedPaid.value, dueDayFilter.value))

const allPaid = computed(
  () =>
    store.expenses.length > 0 &&
    store.pendingExpenses.length === 0,
)
</script>

<template>
  <div class="space-y-5 mx-auto p-4 md:p-8 max-w-5xl">
    <div>
      <h1 class="font-bold text-foreground text-2xl tracking-tight capitalize">
        Gastos
        <span class="font-medium text-neutral-600 dark:text-neutral-400 text-base">
          · {{ periodLabel }}
        </span>
      </h1>
    </div>
    <div class="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
      <ListSearchBar
        id="expense-search"
        v-model="searchQuery"
        aria-label="Buscar gastos"
      />
      <DueDayCalendar
        v-if="ready"
        v-model="dueDayFilter"
        :period-key="currentPeriod"
        :marks="dueDayMarks"
        :items="queriedForMarks"
        mode="status"
        :has-undated="hasUndated"
        allow-period-change
        :disabled="store.loading"
        @update:period-key="setPeriod"
      />
      <Button
        v-if="showInitMonthAction"
        variant="outline"
        size="sm"
        class="gap-1.5 min-h-11 sm:min-h-9 sm:shrink-0"
        :disabled="store.loading || store.isGeneratingForPeriod || initMonthSubmitting"
        @click="handleInitMonth"
      >
        <RefreshCw class="w-4 h-4" />
        Iniciar mes
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <Button
            size="sm"
            class="gap-1.5 min-h-11 sm:min-h-9 sm:shrink-0"
            :disabled="manualExpenseSaving"
          >
            <Plus class="w-4 h-4" />
            <span>Agregar gasto adicional</span>
            <ChevronDown class="w-3.5 h-3.5 opacity-70" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" class="w-56">
          <DropdownMenuItem class="cursor-pointer gap-2" @click="openManualExpenseSheet">
            <Plus class="w-4 h-4 text-neutral-600 dark:text-neutral-400" />
            <span>Ingreso manual</span>
          </DropdownMenuItem>
          <DropdownMenuItem class="cursor-pointer gap-2" @click="scannerDialogOpen = true">
            <Sparkles class="w-4 h-4 text-brand" />
            <span>Escanear comprobante (IA)</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>

    <Card
      v-if="loadError && !store.loading"
      class="shadow-card mx-auto max-w-xl border border-border rounded-3xl"
    >
      <CardContent class="flex flex-col items-center gap-4 py-12">
        <div
          class="flex justify-center items-center bg-rose-50 dark:bg-rose-950/40 rounded-full size-14 text-rose-600 dark:text-rose-400"
        >
          <AlertCircle class="size-7" />
        </div>
        <div class="text-center">
          <p class="font-semibold text-foreground text-base">Error al cargar los gastos</p>
          <p class="mx-auto mt-1 max-w-[36ch] text-neutral-600 dark:text-neutral-400 text-sm">
            {{ loadError }}
          </p>
        </div>
        <Button class="rounded-full px-5" @click="loadExpenses(currentPeriod)">
          <RefreshCw class="size-4" />
          Reintentar
        </Button>
      </CardContent>
    </Card>

    <Tabs v-else v-model="activeTab" class="w-full">
      <TabsList class="grid grid-cols-3 w-full">
        <TabsTrigger value="all">
          Todos
          <span
            v-if="store.expenses.length"
            class="bg-muted ml-1.5 px-1.5 py-0.5 rounded-full text-xs text-neutral-700 dark:text-neutral-200"
          >
            {{ store.expenses.length }}
          </span>
        </TabsTrigger>
        <TabsTrigger value="pending">
          Pendientes
          <span
            v-if="store.pendingExpenses.length"
            class="bg-amber-100 ml-1.5 px-1.5 py-0.5 rounded-full text-xs text-amber-800"
          >
            {{ store.pendingExpenses.length }}
          </span>
        </TabsTrigger>
        <TabsTrigger value="paid">
          Pagados
          <span
            v-if="store.paidExpenses.length"
            class="bg-emerald-100 ml-1.5 px-1.5 py-0.5 rounded-full text-xs text-emerald-800"
          >
            {{ store.paidExpenses.length }}
          </span>
        </TabsTrigger>
      </TabsList>

      <!-- Tab content shared -->
      <TabsContent value="all" :force-mount="true" v-show="activeTab === 'all'" class="mt-4">
        <!-- Skeletons -->
        <div v-if="store.loading" class="gap-3 grid grid-cols-1 sm:grid-cols-2">
          <Skeleton v-for="i in 6" :key="i" class="rounded-2xl h-20" />
        </div>

        <!-- All paid banner -->
        <Card
          v-else-if="allPaid"
          class="bg-emerald-50/60 mb-3 border-emerald-200"
        >
          <CardContent class="flex items-center gap-3 py-4">
            <CheckCircle2 class="w-6 h-6 text-emerald-700 shrink-0" />
            <div>
              <p class="font-semibold text-emerald-800 text-sm">¡Todos los gastos pagados!</p>
              <p class="text-emerald-700 text-xs">No tienes gastos pendientes este mes.</p>
            </div>
          </CardContent>
        </Card>

        <div v-if="!store.loading" class="gap-3 grid grid-cols-1 sm:grid-cols-2">
          <ExpenseListItem
            v-for="expense in visibleExpenses"
            :key="expense.id"
            :expense="expense"
            @toggle="handleToggle"
            @view="openExpenseDetail(expense)"
          />
          <div
            v-if="visibleExpenses.length === 0"
            class="flex flex-col justify-center items-center gap-3 sm:col-span-2 py-16"
          >
            <div class="flex justify-center items-center bg-brand-soft rounded-full size-14">
              <Search v-if="isFilterActive" class="size-7 text-brand" />
              <InboxIcon v-else class="size-7 text-brand" />
            </div>
            <div class="text-center">
              <p class="font-medium text-foreground text-sm">
                {{ isFilterActive ? 'Sin coincidencias' : 'No hay gastos este mes' }}
              </p>
              <p class="mx-auto mt-1 max-w-[32ch] text-neutral-600 dark:text-neutral-400 text-xs">
                {{
                  isFilterActive
                    ? 'Prueba con otro día, nombre o categoría'
                    : 'Inicia el mes desde el Dashboard o agrega un gasto adicional.'
                }}
              </p>
            </div>
          </div>
        </div>
      </TabsContent>

      <TabsContent value="pending" :force-mount="true" v-show="activeTab === 'pending'" class="mt-4">
        <div v-if="store.loading" class="gap-3 grid grid-cols-1 sm:grid-cols-2">
          <Skeleton v-for="i in 4" :key="i" class="rounded-2xl h-20" />
        </div>
        <div v-else class="gap-3 grid grid-cols-1 sm:grid-cols-2">
          <ExpenseListItem
            v-for="expense in visiblePending"
            :key="expense.id"
            :expense="expense"
            @toggle="handleToggle"
            @view="openExpenseDetail(expense)"
          />
          <div
            v-if="visiblePending.length === 0"
            class="flex flex-col justify-center items-center gap-4 sm:col-span-2 py-16"
          >
            <Search v-if="isFilterActive" class="w-10 h-10 text-neutral-600 dark:text-neutral-400" />
            <CheckCircle2 v-else class="w-10 h-10 text-emerald-700" />
            <div class="text-center">
              <p class="font-medium text-foreground text-sm">
                {{ isFilterActive ? 'Sin coincidencias' : '¡Sin pendientes!' }}
              </p>
              <p class="mt-1 text-neutral-600 dark:text-neutral-400 text-xs">
                {{ isFilterActive ? 'Prueba con otro día, nombre o categoría' : 'Todos los gastos están pagados' }}
              </p>
            </div>
          </div>
        </div>
      </TabsContent>

      <TabsContent value="paid" :force-mount="true" v-show="activeTab === 'paid'" class="mt-4">
        <div v-if="store.loading" class="gap-3 grid grid-cols-1 sm:grid-cols-2">
          <Skeleton v-for="i in 4" :key="i" class="rounded-2xl h-20" />
        </div>
        <div v-else class="gap-3 grid grid-cols-1 sm:grid-cols-2">
          <ExpenseListItem
            v-for="expense in visiblePaid"
            :key="expense.id"
            :expense="expense"
            @toggle="handleToggle"
            @view="openExpenseDetail(expense)"
          />
          <div
            v-if="visiblePaid.length === 0"
            class="flex flex-col justify-center items-center gap-4 sm:col-span-2 py-16"
          >
            <Search v-if="isFilterActive" class="w-10 h-10 text-neutral-600 dark:text-neutral-400" />
            <PackageOpen v-else class="w-10 h-10 text-neutral-600 dark:text-neutral-400" />
            <div class="text-center">
              <p class="font-medium text-foreground text-sm">
                {{ isFilterActive ? 'Sin coincidencias' : 'No hay gastos pagados aún' }}
              </p>
              <p v-if="isFilterActive" class="mt-1 text-neutral-600 dark:text-neutral-400 text-xs">
                Prueba con otro día, nombre o categoría
              </p>
            </div>
          </div>
        </div>
      </TabsContent>
    </Tabs>
  </div>

  <ManualExpenseFormSheet
    :open="manualExpenseSheetOpen"
    :saving="manualExpenseSaving"
    :period-key="currentPeriod"
    :initial-data="scannedInitialData"
    @close="manualExpenseSheetOpen = false; scannedInitialData = null"
    @saved="handleManualExpenseSaved"
  />

  <ReceiptScannerDialog
    v-model:open="scannerDialogOpen"
    :period-key="currentPeriod"
    @extracted="handleScannedExpense"
    @fallback-manual="handleFallbackManual"
  />

  <RecordDetailSheet
    :open="detailOpen"
    :record="detailRecord"
    @close="detailOpen = false"
  />
</template>
