# Importación de Excel

La importación está implementada en backend/src/modules/importacion y frontend/src/features/importacion.

POST /api/import/preview prepara sin crear viajes; POST /api/import/confirm confirma filas seleccionadas, con motivo y acuses explícitos. GET /api/import/history conserva historial. Permiso importacion:ejecutar.

Los registros importados son históricos, no reservan recursos ni afirman regreso. Recursos nuevos incompletos quedan inactivos. Mapeo financiero desactivado por defecto. Se conservan columnas de origen.

Lectura diagnóstica, sin base ni confirmación:
Desde backend, ejecutar node --import tsx scripts/verify-source-workbooks.ts <archivo.xlsx>.

Consultar docs/api-contract.md y docs/verificacion.md. No ejecutar scripts antiguos de migración masiva sobre la base real sin revisión de la vista previa.
