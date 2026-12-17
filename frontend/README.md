# Frontend TransporteOps

React/Vite/TypeScript, diseño basado en el export Stitch del usuario. Desde la raíz: npm run dev:web. URL http://127.0.0.1:5173, proxy /api a 127.0.0.1:3001. Backend debe estar iniciado.

App.tsx/context.ts coordinan sesión, navegación, permisos y endpoints autorizados; no se usa /bootstrap. shared/permisos.ts contiene la matriz única y el cliente aplica permisos recibidos por /auth/me. Token en sessionStorage; backend conserva sesiones hasta vencimiento o revocación. Actualiza datos al volver a la pestaña y periódicamente.

Cliente HTTP, multipart y descargas autenticadas en src/lib/api/client.ts. Pantallas por negocio en src/features/. Los datos demo son sintéticos. Ningún Excel real se confirmó durante la implementación.

Consultar ../docs/modulos-pendientes-frontend.md para distinguir módulos con pantalla de APIs listas para conectar después. Contratos en ../docs/api-contract.md. Pruebas: npm test -w frontend; compilación: npm run build desde raíz.
