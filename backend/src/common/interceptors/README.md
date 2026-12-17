# Interceptores

Espacio para interceptores HTTP transversales. La auditoría de negocio actual se escribe dentro de la misma transacción que el cambio, mediante el servicio de auditoría. No debe trasladarse a un interceptor que pueda confirmar el cambio sin guardar su trazabilidad.
