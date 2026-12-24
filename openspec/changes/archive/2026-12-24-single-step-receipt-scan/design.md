## Context

`ReceiptScannerDialog.vue` llama a `scanReceiptAndExtract`, que encadena OCR e IA. El resultado ya abre `ManualExpenseFormSheet` para revisión.

## Goals / Non-Goals

**Goals:** una llamada autenticada, cancelable y con errores que el usuario pueda resolver.

**Non-Goals:** colas o reintentos automáticos.

## Decisions

- **Token**: `auth.currentUser.getIdToken()` en cada escaneo; Firebase lo renueva si hace falta.
- **Cancelación**: un `AbortController` combinado con un timeout algo mayor que el del backend. El backend cancela la inferencia al desconectarse el cliente.
- **Errores**: se decide por `detail.code`, no por el texto. Los códigos están en el design del backend.
- **Validación local**: exigir PNG, JPEG o WEBP; se rechaza HEIC antes de subirlo.

## Estados de UI

- **Vacío**: selección de imagen, como hoy.
- **Procesando**: un solo mensaje y botón Cancelar.
- **No disponible** (`ai_offline`, `auth_unavailable` o red): "El lector de recibos no está disponible", con la foto conservada, Reintentar e Ingreso manual.
- **Otros errores**: mensaje propio para ocupado, límite de uso, imagen inválida y sin datos.
- **Confirmación**: el formulario de revisión, con un aviso para comprobar el importe.

## Risks / Trade-offs

- **[Fuera de la red local el escáner no funciona]** → Mismo aviso de no disponible.
- **[HTTP sin cifrar en la LAN]** → HTTPS recomendado; riesgo aceptado temporalmente.
