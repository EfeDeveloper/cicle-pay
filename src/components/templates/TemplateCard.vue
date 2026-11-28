<script setup lang="ts">
import { computed } from 'vue'
import type { ExpenseTemplate } from '@/types/expense'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { MoreVertical, Pencil, Trash2 } from '@lucide/vue'
import { formatCurrency } from '@/services/expenseService'
import { getCategoryIcon } from '@/lib/categoryVisuals'
import { hasDescription } from '@/lib/recordDetail'

const props = defineProps<{
  template: ExpenseTemplate
}>()

const emit = defineEmits<{
  edit: []
  delete: []
  toggle: [isActive: boolean]
  view: []
}>()

const icon = computed(() => getCategoryIcon(props.template.category))

function handleToggle(val: boolean) {
  emit('toggle', val)
}
</script>

<template>
  <Card
    class="shadow-card rounded-2xl transition-colors"
    :class="!template.isActive ? 'bg-muted/40 border-border/60' : ''"
  >
    <CardContent>
      <div class="flex justify-between items-start gap-2">
        <button
          type="button"
          class="flex-1 min-w-0 text-left rounded-xl p-1 -m-1 space-y-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 cursor-pointer"
          :aria-label="`Ver detalle de ${template.name}`"
          @click="emit('view')"
        >
          <div class="flex items-center gap-3 min-w-0">
            <div class="flex justify-center items-center bg-brand-soft rounded-xl size-10 shrink-0">
              <component :is="icon" class="size-4 text-brand" />
            </div>
            <div class="min-w-0">
              <p class="font-semibold text-sm truncate">{{ template.name }}</p>
              <div class="flex flex-wrap items-center gap-1.5 mt-1">
                <Badge
                  variant="outline"
                  class="px-2 py-0.5 text-xs"
                  :class="template.isActive ? '' : 'badge-inactive text-neutral-600 dark:text-neutral-300'"
                >
                  {{ template.category }}
                </Badge>
                <Badge
                  v-if="hasDescription(template.description)"
                  variant="secondary"
                  class="px-2 py-0.5 text-xs"
                >
                  Nota
                </Badge>
              </div>
            </div>
          </div>

          <div>
            <p class="font-bold tabular-nums text-2xl tracking-tight">
              {{ formatCurrency(template.amount) }}
            </p>
            <p class="mt-1 text-neutral-600 dark:text-neutral-400 text-xs">
              {{ template.isActive ? 'Activa — se genera mensualmente' : 'Inactiva' }}
            </p>
          </div>
        </button>

        <div class="flex items-center gap-1.5 shrink-0">
          <Switch
            :model-value="template.isActive"
            :aria-label="`Activar o desactivar ${template.name}`"
            @update:model-value="handleToggle"
          />
          <DropdownMenu>
            <DropdownMenuTrigger as-child>
              <Button
                variant="ghost"
                size="icon"
                class="min-h-11 min-w-11"
                aria-label="Opciones de plantilla"
              >
                <MoreVertical class="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" class="w-40">
              <DropdownMenuItem @click="emit('edit')" class="gap-2">
                <Pencil class="w-3.5 h-3.5" />
                <span>Editar</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                @click="emit('delete')"
                class="gap-2 text-destructive focus:text-destructive"
              >
                <Trash2 class="w-3.5 h-3.5" />
                <span>Eliminar</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </CardContent>
  </Card>
</template>
