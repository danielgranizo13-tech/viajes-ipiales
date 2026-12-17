# Pantalla de contabilidad y liquidación

`ContabilidadPage.tsx` exporta la página React ejecutable de esta feature.

Consulta y edición de flete, costo, combustible, anticipo, factura, pago y cierre por viaje. Incluye filtros, resumen económico y exportación CSV completa.

ADMIN y CONTADOR acceden. Una contabilidad cerrada sólo se reabre por ADMIN con motivo; el servidor mantiene la auditoría. Los importes están en USD. No incluye facturación electrónica ni comprobantes adjuntos.

