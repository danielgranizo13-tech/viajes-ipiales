# Módulos de producto

Cada feature contiene su pantalla ejecutable en `pages/`: acceso, inicio, viajes, seguimiento, disponibilidad, contabilidad, maestros, reportes y administración.

Las páginas utilizan `useApp()` y el cliente HTTP compartido. No hay archivos `api.ts` o `hooks.ts` vacíos: se extraerán cuando una feature necesite lógica reutilizable. Las carpetas `components/` indican dónde colocar componentes locales cuando se separen de las páginas.

La interfaz adapta el export de Stitch a las funciones realmente disponibles en el backend. Los diseños de GPS, aduanas, certificados, firma digital y 2FA no constituyen funcionalidades implementadas.

