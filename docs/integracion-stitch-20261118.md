# Integración del frontend recibido el 18 de noviembre de 2026

Se integraron las diez referencias de escritorio y móvil de `stitch_transporteops_system_ui (1).zip` en la aplicación React existente. Los HTML y PNG originales se conservan en `design/stitch/next-workflows-20261118/`. Se adaptaron sus pantallas a los datos y permisos reales de TransporteOps; los textos y cifras de ejemplo del ZIP no se cargaron en la base.

| Pantalla | Ruta en la aplicación | Conexión activa |
| --- | --- | --- |
| Importación y lotes | `/importacion`, `/importacion/equivalencias`, `/importacion/:id` | Vista previa/confirmación existentes; nuevas equivalencias de rutas y control de filas y sumas por lote. |
| Agenda y despachos | `/agenda` | Semáforo y fecha estimada; alta, edición, cancelación y despacho de borradores. |
| Liquidación por viaje | `/liquidacion`, `/liquidacion/:id` | Referencias del viaje, importes del libro contable y requisitos documentales de cierre. |
| Tarifas y requisitos | `/tarifas` | Vigencias de tarifas y configuración de documentos obligatorios por ruta. |
| Indicadores operativos y Gerencia | `/indicadores` | Totales y promedios basados en eventos; vista de Gerencia con agregados. |

La navegación oculta las secciones sin permiso. Supervisión usa agenda e indicadores operativos; Contabilidad consulta liquidación y tarifas sin recibir placas ni teléfonos; Gerencia solo ve indicadores agregados. El tarifario consulta `/routes/tariff-options` para obtener nombres básicos de ruta y empresa con `contabilidad:leer`, sin exponer flota.

## Límites de los datos

- El semáforo no confirma disponibilidad por una estimación. Solo el evento final registrado libera un vehículo. Un borrador no reserva recursos; el despacho valida los datos y crea el viaje.
- Los importes de liquidación provienen de contabilidad. La página no calcula una conversión de monedas ni un nuevo saldo a pagar al transportista. El control del lote de Excel compara filas aptas con filas realmente guardadas; no certifica conciliación bancaria.
- Las referencias de planilla, CPI, factura del transportista y efectivo son campos de soporte. Los requisitos documentales están desactivados hasta que la operación configure categorías reales.
- Las maquetas muestran GPS, DIAN/SUNAT, conexión aduanera, tasas de cambio, firma digital y manifiestos. Estas funciones no tienen integración en el backend actual. Los reportes generales sí se descargan en Excel y PDF; la importación aceptada continúa siendo `.xlsx`.
- Los Excel originales de Ipiales y Perú permanecen sin importar a la base habitual. La validación de equivalencias y filas debe hacerse con la persona responsable antes de confirmar datos reales.

## Verificación

- Compilación de frontend y backend correcta.
- 68 pruebas de frontend y 66 de backend correctas; una prueba opcional de migración histórica de PostgreSQL quedó omitida.
- Recorrido real en navegador de las cinco vistas en escritorio y móvil, incluida la creación de un borrador. Las capturas están en `docs/capturas/system-ui-{agenda,equivalencias,liquidacion,tarifas,indicadores}-{desktop,mobile}.png`.
