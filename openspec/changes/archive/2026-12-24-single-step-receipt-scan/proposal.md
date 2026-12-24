## Why

El escaneo hace dos llamadas al backend (OCR e IA) y no envía la sesión del usuario. El backend incorpora un único endpoint con modelo de visión que exige autenticación y sustituye a ambos.

## What Changes

- `receiptService` hace una sola llamada a `POST /api/v1/ai/extract-expense-from-image` con el ID token de Firebase y un timeout.
- El diálogo muestra un único estado de proceso y permite cancelar.
- Si el lector no está disponible, se conserva la foto y se ofrece **Reintentar** o **Ingreso manual**.
- Se elimina la IP de respaldo del código.

## Non-goals

- No cambia el guardado: el usuario sigue revisando el gasto antes de confirmarlo.
- No se guardan imágenes.
- No se modifica `ExpenseTemplate`.

## Capabilities

### Modified Capabilities
- `monthly-expenses`: el escaneo pasa a un solo paso autenticado y cancelable.

## Impact

- **UI**: `ReceiptScannerDialog.vue` y un aviso en `ManualExpenseFormSheet.vue`. **Datos**: `MonthlyExpense` no cambia.
- **Servicio**: `src/services/receiptService.ts`.
- **Dependencias**: ninguna nueva. Requiere el change `receipt-image-extraction` del backend validado con recibos reales.
