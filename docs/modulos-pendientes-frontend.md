# Pantallas conectadas y ampliaciones pendientes

Actualizado el 18 de noviembre de 2026: el segundo ZIP de Stitch ya se integró. Importación y lotes, agenda y borradores, liquidación, tarifas/requisitos e indicadores tienen pantallas conectadas en React. [Detalle de la integración](integracion-stitch-20261118.md).

El backend de la siguiente etapa ya incluye equivalencias y calidad de importación, agenda y borradores, referencias de liquidación, tarifas/requisitos por ruta e indicadores operativos basados en eventos. Las plantillas React de estas cinco áreas siguen pendientes. [Contrato y lista de pantallas](plantillas-nuevos-modulos.md).

La primera integración corresponde a `stitch_transporteops_system_ui.zip`. [Integración anterior](integracion-stitch-system-ui.md) · [Contrato API](api-contract.md).

| Módulo conectado | Dónde usarlo |
| --- | --- |
| Empresas y arrastres | Maestros: alta, edición y activación; arrastre opcional al programar o reasignar. |
| Edición de vehículos, conductores y rutas | Maestros: edición y estado activo; el servidor bloquea recursos en uso. |
| Cancelación y reasignación | Seguimiento → viaje → Gestión del despacho. Sólo PROGRAMADO, sin iniciar y sin bloqueos; motivo y confirmación. |
| Contabilidad detallada | Contabilidad → Detalle: facturas, pagos parciales, gastos, conciliación, cierre y reapertura. Incorporación explícita de saldos anteriores. |
| Cambio manual de moneda | Edición del resumen: USD/PEN/COP con confirmación. Conserva cifras, no convierte; bloqueado con detalle o cierre. |
| Seguridad de cuenta | Seguridad: contraseña, sesiones y autenticador con QR local. Recuperación desde login; administrador emite enlace manual o restablece 2FA. |
| Lotes de importaciones anteriores | Importar Excel → historial → Ver lote: filas, origen, mapeo y viajes realmente guardados. |

## Trabajo que falta

| Ampliación | Qué falta |
| --- | --- |
| Datos reales de Ipiales y Perú | Revisar empresas, rutas, duplicados y campos incompletos antes de confirmar. Los Excel originales siguen intactos y sin importarse a la base habitual. |
| Tasas oficiales y conversión de moneda | Proveedor, fecha/tasa aplicada, redondeo y modelo de conversión. El selector actual conserva las cifras. |
| Bancos y facturación electrónica | Integraciones y credenciales. Los formularios registran movimientos; no transfieren dinero ni emiten comprobantes fiscales. |
| Comprobantes por movimiento | Relacionar documentos con una factura, pago o gasto específico. El módulo general Documentos ya funciona. |
| Recuperación por correo y avisos externos | Proveedor de correo/SMS/WhatsApp. Hoy el administrador entrega manualmente el enlace de recuperación. |
| Códigos de respaldo 2FA | Generación, almacenamiento protegido y consumo. Ya funciona TOTP y restablecimiento administrativo. |
| Reasignación con viaje iniciado | Definir relevo, custodia, etapas e historial. Hoy sólo se permite antes de iniciar. |
| GPS y aduanas | Servicios y contratos para ubicación, manifiestos, DIAN/SUNAT y campos propuestos en la maqueta. |
| Publicación en internet | Dominio, HTTPS, correo, respaldos de base/documentos/clave 2FA y cuentas reales. La entrega sigue siendo local. |

La matriz permanece en shared/permisos.ts; React usa can(...) y el servidor valida cada acción. Contador consulta datos financieros sin flota; Gerencia ve agregados sin exportación. Los errores conservan el formulario y muestran el motivo.

El ZIP es una referencia visual: los datos y acciones provienen de la API. Los originales están bajo design/stitch/system-ui-20261117/. No se necesita una cuenta de Stitch para ejecutar la aplicación.
