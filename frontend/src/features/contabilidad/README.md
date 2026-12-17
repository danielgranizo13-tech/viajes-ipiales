# Contabilidad y liquidación

Implementado en `pages/ContabilidadPage.tsx`.

Consulta y edición de flete, costo, combustible, anticipo, factura, pago y cierre por viaje. Incluye filtros, resumen económico y exportación CSV completa.

ADMIN y CONTADOR acceden. Una contabilidad cerrada sólo se reabre por ADMIN con motivo; el servidor mantiene la auditoría. Los importes están en USD. No incluye facturación electrónica ni comprobantes adjuntos.

Los datos y las mutaciones se consumen mediante `useApp()`; no se mantiene una copia independiente del estado del servidor.

