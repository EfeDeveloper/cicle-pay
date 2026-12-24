import { auth } from '@/lib/firebase'
import type { CreateManualExpenseInput } from '@/types/expense'

interface ExtractedExpensePayload {
  name: string
  amount: number
  category: string
  description?: string | null
  dueDay?: number | null
  periodKey: string
  status: 'pending' | 'paid'
}

interface AiExpenseExtractResponse {
  success: boolean
  expense?: ExtractedExpensePayload | null
}

export type ReceiptScanErrorCode =
  | 'INVALID_FILE'
  | 'FILE_TOO_LARGE'
  | 'NO_EXPENSE'
  | 'UNAUTHENTICATED'
  | 'EMAIL_NOT_VERIFIED'
  | 'RATE_LIMITED'
  | 'BUSY'
  | 'TIMEOUT'
  | 'UNAVAILABLE'
  | 'FAILED'
  | 'CANCELLED'

const ERROR_MESSAGES: Record<ReceiptScanErrorCode, string> = {
  INVALID_FILE: 'Formato de imagen no soportado. Usa archivos PNG, JPG o WEBP.',
  FILE_TOO_LARGE: 'La imagen es demasiado grande. Usa una de hasta 10 MB y 25 megapíxeles.',
  NO_EXPENSE:
    'No pudimos identificar los datos del gasto. Prueba con una foto más nítida e iluminada.',
  UNAUTHENTICATED: 'Tu sesión no es válida. Cierra sesión y vuelve a entrar.',
  EMAIL_NOT_VERIFIED:
    'Verifica tu correo para usar el lector: abre el enlace que te enviamos y pulsa Reintentar.',
  RATE_LIMITED: 'Alcanzaste el límite de escaneos. Intenta de nuevo en un minuto.',
  BUSY: 'Se está procesando otro comprobante. Intenta de nuevo en unos segundos.',
  TIMEOUT: 'El lector de recibos tardó demasiado en responder.',
  UNAVAILABLE:
    'El lector de recibos no está disponible.',
  FAILED: 'El lector de recibos no pudo procesar la imagen.',
  CANCELLED: 'Escaneo cancelado.',
}

/** Códigos de `detail.code` que devuelve el backend. */
const BACKEND_ERROR_CODES: Record<string, ReceiptScanErrorCode> = {
  invalid_image: 'INVALID_FILE',
  image_too_large: 'FILE_TOO_LARGE',
  unextractable_expense: 'NO_EXPENSE',
  unauthenticated: 'UNAUTHENTICATED',
  email_not_verified: 'EMAIL_NOT_VERIFIED',
  rate_limited: 'RATE_LIMITED',
  ai_busy: 'BUSY',
  ai_timeout: 'TIMEOUT',
  ai_offline: 'UNAVAILABLE',
  auth_unavailable: 'UNAVAILABLE',
}

/** Errores en los que repetir con la misma foto no cambiaría el resultado. */
const NEEDS_ANOTHER_IMAGE: readonly ReceiptScanErrorCode[] = [
  'INVALID_FILE',
  'FILE_TOO_LARGE',
  'NO_EXPENSE',
]

export class ReceiptScanError extends Error {
  readonly code: ReceiptScanErrorCode

  constructor(code: ReceiptScanErrorCode, message = ERROR_MESSAGES[code]) {
    super(message)
    this.name = 'ReceiptScanError'
    this.code = code
  }

  get needsAnotherImage(): boolean {
    return NEEDS_ANOTHER_IMAGE.includes(this.code)
  }
}

export const RECEIPT_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp']
const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024

/** Mayor que la espera máxima del backend (cola de 5 s + 60 s de respuesta de la IA). */
const REQUEST_TIMEOUT_MS = 75_000

function getBackendBaseUrl(): string {
  const url = import.meta.env.VITE_BACKEND_API_URL
  if (!url) {
    console.error('Falta configurar VITE_BACKEND_API_URL.')
    throw new ReceiptScanError('UNAVAILABLE')
  }
  return url.replace(/\/+$/, '')
}

function validateReceiptFile(file: File): void {
  if (!RECEIPT_MIME_TYPES.includes(file.type)) {
    throw new ReceiptScanError('INVALID_FILE')
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    throw new ReceiptScanError('FILE_TOO_LARGE')
  }
}

async function getIdToken(): Promise<string> {
  const user = auth.currentUser
  if (!user) throw new ReceiptScanError('UNAUTHENTICATED')
  try {
    const { token, claims } = await user.getIdTokenResult()
    if (claims.email_verified === true) return token

    // El token no refleja una verificación reciente hasta que se renueva.
    await user.reload()
    if (!user.emailVerified) throw new ReceiptScanError('EMAIL_NOT_VERIFIED')
    return await user.getIdToken(true)
  } catch (err) {
    if (err instanceof ReceiptScanError) throw err
    const code = (err as { code?: string }).code
    throw new ReceiptScanError(
      code === 'auth/network-request-failed' ? 'UNAVAILABLE' : 'UNAUTHENTICATED',
    )
  }
}

async function toScanError(response: Response): Promise<ReceiptScanError> {
  let detail: { code?: string; message?: string } | undefined
  try {
    detail = (await response.json())?.detail
  } catch {
    // Respuesta sin JSON (por ejemplo, de un proxy): se usa el error genérico.
  }
  const code = BACKEND_ERROR_CODES[detail?.code ?? ''] ?? 'FAILED'
  // Solo este mensaje aporta algo que el frontend no sabe: los segundos de espera.
  return new ReceiptScanError(code, code === 'RATE_LIMITED' ? detail?.message : undefined)
}

/**
 * Envía la foto del comprobante al backend y devuelve el gasto propuesto,
 * que el usuario debe revisar antes de guardarlo.
 */
export async function scanReceipt(
  file: File,
  options: { periodKey?: string; signal: AbortSignal },
): Promise<CreateManualExpenseInput> {
  const { periodKey, signal } = options
  validateReceiptFile(file)
  const backendUrl = getBackendBaseUrl()
  const token = await getIdToken()

  const body = new FormData()
  body.append('file', file)
  if (periodKey) body.append('period_key', periodKey)

  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  let result: AiExpenseExtractResponse
  try {
    const response = await fetch(`${backendUrl}/api/v1/ai/extract-expense-from-image`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body,
      signal: AbortSignal.any([signal, timeout]),
    })
    if (!response.ok) throw await toScanError(response)
    result = (await response.json()) as AiExpenseExtractResponse
  } catch (err) {
    if (signal.aborted) throw new ReceiptScanError('CANCELLED')
    if (err instanceof ReceiptScanError) throw err
    if (timeout.aborted) throw new ReceiptScanError('TIMEOUT')
    throw new ReceiptScanError('UNAVAILABLE')
  }

  const { expense } = result
  if (!result.success || !expense) throw new ReceiptScanError('NO_EXPENSE')

  return {
    name: expense.name,
    amount: expense.amount,
    category: expense.category,
    periodKey: expense.periodKey,
    dueDay: expense.dueDay ?? null,
    description: expense.description || undefined,
    status: expense.status,
  }
}
