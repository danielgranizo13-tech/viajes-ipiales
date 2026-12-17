# Informe de Ipiales y Perú

El informe incluye los viajes de TransporteOps y las filas con fecha de los archivos originales: 661 de la hoja IPIALES y 532 de la hoja Hoja1 de Perú. Las filas del Excel se identifican por destino y número de fila. Se guardan en la base del informe con sus valores de origen. Las correcciones de la ficha se conservan por separado. La carga no crea viajes operativos ni movimientos contables.

## Captura

En **Informe Ipiales y Perú**, elige destino y viaje. El sistema identifica Ipiales por la ruta colombiana con destino o nombre Ipiales y Perú por el país de la ruta. La fecha, conductor, placa, ruta y flete se proponen desde el viaje; la ficha permite corregirlos solo para el informe, sin cambiar el viaje ni sus importes contables. El mes se calcula a partir de la fecha. La ficha puede corregirse incluso después del cierre contable.

| Ambos destinos | Solo Ipiales | Solo Perú |
| --- | --- | --- |
| Fecha, mes, conductor, placa/vehículo, ruta, flete | Arrastre, operadora, descargue (I), detalle, descargue, stand by, factura NVP, planilla, combustible total, efectivo, flete a TCI, No. factura, factura trans., flete transp., CxC - TCI | Empresa, producto, CPI, pago de flete |

`CxC - TCI` se calcula como `flete + descargue + stand by`, igual que la fórmula de la hoja Ipiales. Se distingue `descargue (I)` (texto) de `descargue` (importe). Planilla, CPI y números de factura son texto para conservar ceros iniciales. Los campos que no aparecen en el libro de cada destino no se solicitan en su formulario.

## Descarga

**Descargar Excel** genera `informe-ipiales-peru.xlsx` con una hoja llamada `Informe Ipiales Perú`. La primera columna es **Destino**, con filtro de Excel; admite ver solo Ipiales o solo Perú. La segunda columna es el código del viaje; siguen las columnas comunes y la unión de las columnas particulares. Los campos que no corresponden al destino quedan vacíos. Además, incluye las pestañas **Ipiales** y **Perú**, cada una con solo las columnas de su plantilla original. También se puede elegir un destino antes de descargar para generar un archivo reducido. La primera fila tiene autofiltro y permanece fija al desplazarse. Fecha y dinero tienen formato de Excel.

En **Reportes e indicadores**, el enlace **Excel de Perú e Ipiales** abre el informe combinado. El Excel de la selección contable también identifica el destino, conservando sus propios filtros y permisos.

## Acceso y API

Solo ADMIN tiene inicialmente `informes_ruta:leer`, `informes_ruta:editar` y `informes_ruta:exportar`. Esto preserva la separación previa: CONTADOR no recibe flota ni nombres de conductores y GERENCIA solo ve agregados. Se guardan cambios en `OperationDetail.reportFields` y un evento de auditoría de la ficha.

| Método | Ruta | Uso |
| --- | --- | --- |
| GET | `/api/reports/routes?tipo=todos\|IPIALES\|PERU` | Lista de viajes elegibles |
| GET | `/api/reports/routes/:id` | Ficha y valores propuestos |
| PUT | `/api/reports/routes/:id` | Guarda `{ "fields": { ... } }` |
| GET | `/api/reports/routes/excel?tipo=todos\|IPIALES\|PERU` | Descarga XLSX |

Para ejecutar en este equipo, inicia backend y frontend con los scripts indicados en el README y abre `http://127.0.0.1:5173/reportes/rutas` con una cuenta administradora.
