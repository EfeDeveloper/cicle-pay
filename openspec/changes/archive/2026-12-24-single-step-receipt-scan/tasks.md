## 1. Servicio

- [x] 1.1 Sustituir las dos llamadas de `receiptService.ts` por una con ID token, timeout y cancelación.
- [x] 1.2 Mapear `detail.code` a errores tipados, alinear la validación de formatos y retirar la IP de respaldo.

## 2. Interfaz

- [x] 2.1 [ui] Definir los estados de proceso, no disponible y error del diálogo.
- [x] 2.2 Actualizar `ReceiptScannerDialog.vue` con un solo estado, Cancelar y reintento con la misma foto.
- [x] 2.3 Añadir en la revisión el aviso para comprobar el importe.

## 3. Verificación

- [x] 3.1 Ejecutar `pnpm build`.
- [x] 3.2 [qa] Probar en móvil y escritorio: éxito, cancelación, límite de uso y Mac apagada.
