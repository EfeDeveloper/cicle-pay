<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { CreateManualExpenseInput } from '@/types/expense'
import { auth } from '@/lib/firebase'
import { sendVerificationEmail } from '@/services/authService'
import { toast } from 'vue-sonner'
import { RECEIPT_MIME_TYPES, ReceiptScanError, scanReceipt } from '@/services/receiptService'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Camera,
  Image as ImageIcon,
  UploadCloud,
  Sparkles,
  AlertCircle,
  Loader2,
  X,
  FileText,
} from '@lucide/vue'

const props = withDefaults(
  defineProps<{
    open: boolean
    periodKey?: string
  }>(),
  {
    periodKey: undefined,
  },
)

const emit = defineEmits<{
  'update:open': [value: boolean]
  extracted: [payload: CreateManualExpenseInput]
  fallbackManual: []
}>()

const galleryInput = ref<HTMLInputElement | null>(null)
const cameraInput = ref<HTMLInputElement | null>(null)
const isDragging = ref(false)

type ScanStatus = 'idle' | 'processing' | 'error'
const status = ref<ScanStatus>('idle')
const scanError = ref<ReceiptScanError | null>(null)
const currentFile = ref<File | null>(null)
let activeScan: AbortController | null = null

const acceptedTypes = RECEIPT_MIME_TYPES.join(',')
const isProcessing = computed(() => status.value === 'processing')

watch(
  () => props.open,
  (open) => {
    if (open) {
      resetState()
    } else {
      abortScan()
    }
  },
)

onBeforeUnmount(abortScan)

function abortScan() {
  activeScan?.abort()
  activeScan = null
}

function resetState() {
  abortScan()
  status.value = 'idle'
  scanError.value = null
  currentFile.value = null
  if (galleryInput.value) galleryInput.value.value = ''
  if (cameraInput.value) cameraInput.value.value = ''
}

function handleClose() {
  if (isProcessing.value) return
  emit('update:open', false)
}

function triggerGallery() {
  galleryInput.value?.click()
}

function triggerCamera() {
  cameraInput.value?.click()
}

function onFileSelected(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  if (file) {
    processFile(file)
  }
}

function onDrop(event: DragEvent) {
  isDragging.value = false
  const file = event.dataTransfer?.files?.[0]
  if (file) {
    processFile(file)
  }
}

async function processFile(file: File) {
  abortScan()
  const scan = new AbortController()
  activeScan = scan
  currentFile.value = file
  scanError.value = null
  status.value = 'processing'

  try {
    const expense = await scanReceipt(file, {
      periodKey: props.periodKey,
      signal: scan.signal,
    })
    if (activeScan !== scan) return
    emit('extracted', expense)
    emit('update:open', false)
  } catch (err: unknown) {
    // Cancelado o sustituido por otro escaneo: ya no hay nada que mostrar.
    if (activeScan !== scan) return
    scanError.value = err instanceof ReceiptScanError ? err : new ReceiptScanError('FAILED')
    status.value = 'error'
  }
}

function handleRetry() {
  if (currentFile.value) processFile(currentFile.value)
}

const sendingVerification = ref(false)

async function resendVerification() {
  const user = auth.currentUser
  if (!user || sendingVerification.value) return
  sendingVerification.value = true
  try {
    await sendVerificationEmail(user)
    toast.success('Te enviamos un correo de verificación.')
  } catch {
    toast.error('No se pudo enviar el correo. Intenta de nuevo en unos minutos.')
  } finally {
    sendingVerification.value = false
  }
}

function handleFallbackManual() {
  emit('update:open', false)
  emit('fallbackManual')
}
</script>

<template>
  <!-- Inputs ocultos para captura -->
  <input
    ref="galleryInput"
    type="file"
    :accept="acceptedTypes"
    class="hidden"
    @change="onFileSelected"
  />
  <input
    ref="cameraInput"
    type="file"
    :accept="acceptedTypes"
    capture="environment"
    class="hidden"
    @change="onFileSelected"
  />

  <AlertDialog :open="open" @update:open="(val) => !isProcessing && emit('update:open', val)">
    <AlertDialogContent class="sm:max-w-md">
      <AlertDialogHeader>
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <div class="flex size-9 items-center justify-center rounded-xl bg-brand/10 text-brand">
              <Sparkles class="size-5" />
            </div>
            <AlertDialogTitle class="text-base sm:text-lg">
              Escanear comprobante
            </AlertDialogTitle>
          </div>
          <Button
            v-if="!isProcessing"
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Cerrar"
            class="size-11 rounded-full text-neutral-600 hover:text-foreground dark:text-neutral-400"
            @click="handleClose"
          >
            <X class="size-4" />
          </Button>
        </div>
        <AlertDialogDescription class="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400">
          Sube una foto o factura para que la IA extraiga el nombre, monto, categoría y fecha automáticamente.
        </AlertDialogDescription>
      </AlertDialogHeader>

      <!-- Estado: Espera / Selección de archivo (Idle) -->
      <div v-if="status === 'idle'" class="space-y-4 py-2">
        <!-- Opciones móviles rápidas -->
        <div class="grid grid-cols-2 gap-2 sm:hidden">
          <Button
            type="button"
            variant="outline"
            class="flex h-24 flex-col items-center justify-center gap-2 rounded-2xl border-dashed border-2 hover:border-brand hover:bg-brand/5"
            @click="triggerCamera"
          >
            <Camera class="size-6 text-brand" />
            <span class="text-xs font-medium">Tomar foto</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            class="flex h-24 flex-col items-center justify-center gap-2 rounded-2xl border-dashed border-2 hover:border-brand hover:bg-brand/5"
            @click="triggerGallery"
          >
            <ImageIcon class="size-6 text-brand" />
            <span class="text-xs font-medium">Subir imagen</span>
          </Button>
        </div>

        <!-- Zona Drag & Drop (Desktop y pantallas medianas) -->
        <button
          type="button"
          class="hidden sm:flex w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-6 text-center transition-colors cursor-pointer outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          :class="isDragging ? 'border-brand bg-brand/5' : 'border-border/80 hover:border-brand/60 hover:bg-muted/30'"
          @dragover.prevent="isDragging = true"
          @dragleave.prevent="isDragging = false"
          @drop.prevent="onDrop"
          @click="triggerGallery"
        >
          <div class="flex size-12 items-center justify-center rounded-full bg-brand-soft text-brand">
            <UploadCloud class="size-6" />
          </div>
          <div>
            <p class="text-sm font-medium">Arrastra tu comprobante aquí o haz clic para explorar</p>
            <p class="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">PNG, JPG o WEBP (máx. 10 MB)</p>
          </div>
        </button>

        <p class="text-xs text-neutral-600 dark:text-neutral-400 text-center">
          La imagen se analiza en tu red local y no se almacena.
        </p>
      </div>

      <!-- Estado: Procesando -->
      <div v-else-if="isProcessing" role="status" class="space-y-4 py-6 text-center">
        <div class="relative mx-auto flex size-14 items-center justify-center rounded-full bg-brand/10 text-brand">
          <Loader2 class="size-7 animate-spin" />
        </div>

        <div class="space-y-1.5">
          <p class="text-sm font-medium text-foreground">Leyendo comprobante...</p>
          <p class="text-xs text-neutral-600 dark:text-neutral-400">
            Suele tardar entre 5 y 15 segundos.
          </p>
        </div>
      </div>

      <!-- Estado: Error -->
      <div v-else-if="status === 'error'" role="alert" class="space-y-4 py-4 text-center">
        <div class="mx-auto flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <AlertCircle class="size-6" />
        </div>
        <div class="space-y-1">
          <p class="text-sm font-semibold text-foreground">No pudimos procesar el comprobante</p>
          <p class="text-xs text-neutral-600 dark:text-neutral-400 px-2">
            {{ scanError?.message }}
          </p>
          <p
            v-if="currentFile && !scanError?.needsAnotherImage"
            class="text-xs text-neutral-600 dark:text-neutral-400 px-2"
          >
            Conservamos tu foto para que puedas reintentar.
          </p>
          <Button
            v-if="scanError?.code === 'EMAIL_NOT_VERIFIED'"
            type="button"
            variant="link"
            class="min-h-11"
            :disabled="sendingVerification"
            @click="resendVerification"
          >
            {{ sendingVerification ? 'Enviando...' : 'Enviar correo de verificación' }}
          </Button>
        </div>
      </div>

      <AlertDialogFooter class="flex flex-row gap-2 sm:justify-end">
        <template v-if="status === 'idle'">
          <Button variant="outline" class="flex-1 sm:flex-initial" @click="handleClose">
            Cancelar
          </Button>
          <Button class="hidden sm:inline-flex flex-1 sm:flex-initial gap-1.5" @click="triggerGallery">
            <FileText class="size-4" />
            Elegir archivo
          </Button>
        </template>

        <template v-else-if="isProcessing">
          <Button variant="outline" class="flex-1 sm:flex-initial" @click="resetState">
            Cancelar
          </Button>
        </template>

        <template v-else-if="status === 'error'">
          <Button variant="outline" class="flex-1 sm:flex-initial" @click="handleFallbackManual">
            Ingreso manual
          </Button>
          <Button
            v-if="scanError?.needsAnotherImage"
            class="flex-1 sm:flex-initial"
            @click="resetState"
          >
            Elegir otra imagen
          </Button>
          <Button v-else class="flex-1 sm:flex-initial" @click="handleRetry">
            Reintentar
          </Button>
        </template>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
