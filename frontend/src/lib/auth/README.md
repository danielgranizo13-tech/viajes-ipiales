# Permisos visuales

`permissions.ts` define `canOperate` (ADMIN/SUPERVISOR), `canAccount` (ADMIN/CONTADOR) y `canAdminister` (ADMIN).

La sesión se conserva en `sessionStorage` mediante el cliente HTTP. Estos permisos organizan navegación y acciones visibles; las restricciones reales se verifican también en el backend. El supervisor no recibe importes contables.

