<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useTemplateStore } from '@/stores/templateStore'
import type { ExpenseTemplate } from '@/types/expense'
import TemplateFormSheet from '@/components/templates/TemplateFormSheet.vue'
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import DueDayCalendar from '@/components/lists/DueDayCalendar.vue'
import ListSearchBar from '@/components/lists/ListSearchBar.vue'
import RecordDetailSheet from '@/components/records/RecordDetailSheet.vue'
import { filterTemplates } from '@/lib/filterTemplates'
import {
  buildDueDayMarks,
  filterByDueDay,
  type DueDayFilter,
} from '@/lib/dueDayCalendar'
import { toTemplateDetail, type RecordDetail } from '@/lib/recordDetail'
import { AlertCircle, Plus, RefreshCw } from '@lucide/vue'

const store = useTemplateStore()
const localLoadError = ref<string | null>(null)
const loadError = computed(() => localLoadError.value || store.error)

async function loadTemplates() {
  localLoadError.value = null
  try {
    await store.fetchTemplates()
  } catch {
    localLoadError.value =
      'No se pudieron cargar las plantillas. Verifica tu conexión e intenta nuevamente.'
  }
}

onMounted(loadTemplates)

// ─── Tabs ─────────────────────────────────────────────────────────────────
const activeTab = ref<'all' | 'active' | 'inactive'>('all')
const searchQuery = ref('')
const dueDayFilter = ref<DueDayFilter>(null)

const queriedTemplates = computed(() => {
  let list = store.templates
  if (activeTab.value === 'active') list = list.filter((t) => t.isActive)
  if (activeTab.value === 'inactive') list = list.filter((t) => !t.isActive)
  return filterTemplates(list, searchQuery.value)
})

const dueDayMarks = computed(() => buildDueDayMarks(queriedTemplates.value, 'presence'))
const hasUndated = computed(() => queriedTemplates.value.some((item) => item.dueDay == null))
const filteredTemplates = computed(() => filterByDueDay(queriedTemplates.value, dueDayFilter.value))

const isFilterActive = computed(() => searchQuery.value.trim().length > 0 || dueDayFilter.value !== null)
const activeCount = computed(() => store.templates.filter((template) => template.isActive).length)
const inactiveCount = computed(() => store.templates.length - activeCount.value)

// ─── Sheet (crear/editar) ─────────────────────────────────────────────────
const sheetOpen = ref(false)
const saving = ref(false)
const selectedTemplate = ref<ExpenseTemplate | undefined>(undefined)
const detailOpen = ref(false)
const detailRecord = ref<RecordDetail | null>(null)

function openDetail(template: ExpenseTemplate) {
  detailRecord.value = toTemplateDetail(template)
  detailOpen.value = true
}

function openCreate() {
  selectedTemplate.value = undefined
  sheetOpen.value = true
}

function openEdit(template: ExpenseTemplate) {
  selectedTemplate.value = template
  sheetOpen.value = true
}

function closeSheet() {
  sheetOpen.value = false
  selectedTemplate.value = undefined
}

async function handleSaved(data: Omit<ExpenseTemplate, 'id' | 'createdAt' | 'updatedAt'>) {
  if (saving.value) return
  saving.value = true
  try {
    if (selectedTemplate.value) {
      await store.editTemplate(selectedTemplate.value.id, data)
    } else {
      await store.addTemplate(data)
    }
    closeSheet()
  } catch {
    // El store muestra el toast de error; el formulario permanece abierto
  } finally {
    saving.value = false
  }
}

// ─── Delete dialog ────────────────────────────────────────────────────────
const deleteDialogOpen = ref(false)
const templateToDelete = ref<ExpenseTemplate | null>(null)

function confirmDelete(template: ExpenseTemplate) {
  templateToDelete.value = template
  deleteDialogOpen.value = true
}

async function executeDelete() {
  if (templateToDelete.value) {
    try {
      await store.removeTemplate(templateToDelete.value.id)
      templateToDelete.value = null
      deleteDialogOpen.value = false
    } catch {
      // El store ya muestra el toast de error
    }
  } else {
    deleteDialogOpen.value = false
  }
}

// ─── Toggle active ────────────────────────────────────────────────────────
async function handleToggle(id: string, isActive: boolean) {
  try {
    await store.toggleActive(id, isActive)
  } catch {
    // El store ya muestra el toast de error
  }
}
</script>

<template>
  <div class="space-y-5 mx-auto p-4 md:p-8 max-w-5xl">
    <div>
      <h1 class="font-bold text-foreground text-2xl tracking-tight">Plantillas</h1>
    </div>
    <div class="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
      <ListSearchBar
        id="template-search"
        v-model="searchQuery"
        aria-label="Buscar plantillas"
      />
      <DueDayCalendar
        v-if="!store.loading && store.templates.length > 0"
        v-model="dueDayFilter"
        :marks="dueDayMarks"
        mode="presence"
        :has-undated="hasUndated"
      />
      <Button size="sm" @click="openCreate" class="gap-1.5 min-h-11 sm:min-h-9 sm:shrink-0">
        <Plus class="w-4 h-4" />
        Nueva plantilla
      </Button>
    </div>
    <p class="text-neutral-600 dark:text-neutral-400 text-xs">
      {{ activeCount }} activas ·
      {{ store.templates.length }} total
    </p>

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
          <p class="font-semibold text-foreground text-base">Error al cargar las plantillas</p>
          <p class="mx-auto mt-1 max-w-[36ch] text-neutral-600 dark:text-neutral-400 text-sm">
            {{ loadError }}
          </p>
        </div>
        <Button class="rounded-full px-5" @click="loadTemplates">
          <RefreshCw class="size-4" />
          Reintentar
        </Button>
      </CardContent>
    </Card>

    <!-- Tabs -->
    <Tabs v-else v-model="activeTab" class="w-full">
      <TabsList class="w-full grid grid-cols-3">
        <TabsTrigger value="all">
          Todas
          <span
            v-if="store.templates.length"
            class="ml-1.5 text-xs text-neutral-700 dark:text-neutral-200 bg-muted rounded-full px-1.5 py-0.5"
          >
            {{ store.templates.length }}
          </span>
        </TabsTrigger>
        <TabsTrigger value="active">
          Activas
          <span
            v-if="activeCount"
            class="ml-1.5 text-xs bg-emerald-100 text-emerald-800 rounded-full px-1.5 py-0.5"
          >
            {{ activeCount }}
          </span>
        </TabsTrigger>
        <TabsTrigger value="inactive">
          Inactivas
          <span
            v-if="inactiveCount"
            class="ml-1.5 text-xs bg-amber-100 text-amber-800 rounded-full px-1.5 py-0.5"
          >
            {{ inactiveCount }}
          </span>
        </TabsTrigger>
      </TabsList>

      <!-- Tab content -->
      <TabsContent value="all" :force-mount="true" v-show="activeTab === 'all'" class="mt-4">
        <TemplatesTabContent
          :loading="store.loading"
          :templates="filteredTemplates"
          :search-active="isFilterActive"
          @edit="openEdit"
          @delete="confirmDelete"
          @toggle="handleToggle"
          @view="openDetail"
        />
      </TabsContent>
      <TabsContent value="active" :force-mount="true" v-show="activeTab === 'active'" class="mt-4">
        <TemplatesTabContent
          :loading="store.loading"
          :templates="filteredTemplates"
          :search-active="isFilterActive"
          @edit="openEdit"
          @delete="confirmDelete"
          @toggle="handleToggle"
          @view="openDetail"
        />
      </TabsContent>
      <TabsContent value="inactive" :force-mount="true" v-show="activeTab === 'inactive'" class="mt-4">
        <TemplatesTabContent
          :loading="store.loading"
          :templates="filteredTemplates"
          :search-active="isFilterActive"
          @edit="openEdit"
          @delete="confirmDelete"
          @toggle="handleToggle"
          @view="openDetail"
        />
      </TabsContent>
    </Tabs>
  </div>

  <!-- Sheet crear/editar -->
  <TemplateFormSheet
    :open="sheetOpen"
    :template="selectedTemplate"
    :saving="saving"
    @close="closeSheet"
    @saved="handleSaved"
  />

  <!-- Delete confirmation dialog -->
  <AlertDialog :open="deleteDialogOpen" @update:open="deleteDialogOpen = $event">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>¿Eliminar plantilla?</AlertDialogTitle>
        <AlertDialogDescription>
          Esta acción no se puede deshacer. La plantilla
          <strong>{{ templateToDelete?.name }}</strong> será eliminada permanentemente.
          Los gastos ya generados no se verán afectados.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel @click="deleteDialogOpen = false">Cancelar</AlertDialogCancel>
        <AlertDialogAction
          @click="executeDelete"
          class="bg-destructive text-white hover:bg-destructive/90"
        >
          Eliminar
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>

  <RecordDetailSheet
    :open="detailOpen"
    :record="detailRecord"
    @close="detailOpen = false"
  />
</template>

<!-- Inline sub-component for tab content (avoid duplicating template code) -->
<script lang="ts">
import { defineComponent, h } from 'vue'
import type { PropType } from 'vue'
import TemplateCardComp from '@/components/templates/TemplateCard.vue'
import SkeletonComp from '@/components/ui/skeleton/Skeleton.vue'
import { LayoutTemplate as LT } from '@lucide/vue'

const TemplatesTabContent = defineComponent({
  name: 'TemplatesTabContent',
  props: {
    loading: Boolean,
    searchActive: Boolean,
    templates: {
      type: Array as PropType<ExpenseTemplate[]>,
      required: true,
    },
  },
  emits: ['edit', 'delete', 'toggle', 'view'],
  setup(props, { emit }) {
    return () => {
      if (props.loading) {
        return h('div', { class: 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3' }, [
          ...Array.from({ length: 6 }, (_, i) =>
            h(SkeletonComp, { key: i, class: 'h-28 rounded-2xl' }),
          ),
        ])
      }

      if (props.templates.length === 0) {
        return h(
          'div',
          { class: 'flex flex-col items-center justify-center py-16 gap-4' },
          [
            h('div', { class: 'flex justify-center items-center bg-brand-soft rounded-full size-14' }, [
              h(LT, { class: 'size-7 text-brand' }),
            ]),
            h('div', { class: 'text-center' }, [
              h(
                'p',
                { class: 'text-sm font-medium text-foreground' },
                props.searchActive ? 'Sin coincidencias' : 'Sin plantillas',
              ),
              h(
                'p',
                { class: 'text-xs text-neutral-600 dark:text-neutral-400 mt-1' },
                props.searchActive
                  ? 'Prueba con otro día, nombre o categoría'
                  : 'Crea plantillas para generar gastos automáticamente cada mes',
              ),
            ]),
          ],
        )
      }

      return h('div', { class: 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3' }, [
        ...props.templates.map((template) =>
          h(TemplateCardComp, {
            key: template.id,
            template,
            onEdit: () => emit('edit', template),
            onDelete: () => emit('delete', template),
            onToggle: (v: boolean) => emit('toggle', template.id, v),
            onView: () => emit('view', template),
          }),
        ),
      ])
    }
  },
})

export { TemplatesTabContent }
</script>
