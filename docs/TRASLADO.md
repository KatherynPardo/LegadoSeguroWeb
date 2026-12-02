# LegadoSeguro: documento de traslado

Todo lo necesario para continuar el proyecto en otro equipo o en otra sesión de trabajo: qué es, cómo se ejecuta, en qué estado está, cómo se trabaja y qué falta. Estado a **16/11/2026**.

## 1. Qué es

**LegadoSeguro** es una plataforma web de gestión de legado y testamento digital. El **propietario** registra sus activos digitales (cuentas, correos, tarjetas…), designa **herederos** y define una **regla de liberación**; si deja de entrar durante cierto tiempo, el sistema abre un proceso y entrega los activos a los herederos que lo confirman. Un **administrador** supervisa usuarios, auditoría y catálogo de documentos.

- **Autora:** Katheryn Pardo Acosta (proyecto individual; su compañera se retiró del curso).
- **Curso:** JavaScript Avanzado, UTP, ciclo VI, 2026-02.
- **Repositorio:** https://github.com/KatherynPardo/LegadoSeguroWeb (rama `master`).
- **Proyectos distintos (no mezclar):** SkillBank (Spring Boot) e Integrador I.

## 2. Tecnología

| Capa | Tecnología |
|---|---|
| Frontend | Angular 22 (sin `zone.js`: componentes independientes y *signals*), Bootstrap 5.3, fuente Inter |
| Backend | Node.js 24 + Express 4 + TypeScript, `tsx` para desarrollo |
| Base de datos | Supabase (PostgreSQL), 33 tablas, migraciones `001` a `022` en `supabase/migrations/` |
| Seguridad | bcryptjs (contraseñas), JWT (sesiones), AES-256-GCM con `ENCRYPTION_KEY` (datos sensibles, valores `enc:`) |
| Correo | nodemailer con Gmail (contraseña de aplicación); sin `SMTP_HOST` los códigos salen en la consola del backend |
| DNI | apiperu.dev (RENIEC) a través del backend |
| Visión por computador | MediaPipe Face Detector (`@mediapipe/tasks-vision`), corre en el navegador |

Estructura por capas del backend: `routes → controllers → services → base de datos` (`models` = tipos, `middlewares` = sesión, rol y límites, `utils` = cifrado, IP, validaciones). Frontend: `pages` (una por pantalla), `components` (modal, menú, logo, solicitud), `services` (hablan con la API), `models`, `core` (guardias, interceptor, `api.config.ts`).

## 3. Cómo ejecutarlo en otro equipo

Requisitos: Node.js 24 y npm 11, Git, Google Chrome (para las herramientas), una base de Supabase.

```bash
git clone https://github.com/KatherynPardo/LegadoSeguroWeb.git
cd LegadoSeguroWeb/backend
npm install
copy .env.example .env
```

Completa `backend/.env` (el archivo real **no está en GitHub**; cópialo desde el equipo original por un medio privado o créalo de nuevo):

| Variable | Qué poner |
|---|---|
| `DATABASE_URL` | Cadena de conexión de Supabase (Connect → Session pooler) con la contraseña real |
| `PORT` | `5000` |
| `JWT_SECRET` | Cadena larga al azar: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `ENCRYPTION_KEY` | Frase larga. **No cambiarla después** de guardar datos: no se podrían leer |
| `TRUST_PROXY` | `0` en local; `1` al desplegar detrás de un proxy (Render, Railway, Vercel) |
| `DNI_PROVIDER` / `DNI_API_TOKEN` | `apiperu` y el token (opcional; sin token los nombres se escriben a mano) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Gmail con contraseña de aplicación (opcional; sin `SMTP_HOST` los códigos salen en la consola) |

Base de datos: si se usa un proyecto de Supabase nuevo, ejecutar en el **SQL Editor** las migraciones `001` a `022` en orden. Si se usa el proyecto existente, ya están aplicadas.

```bash
npm run dev
```

En otra terminal:

```bash
cd frontend
npm install
npx ng serve
```

Comprobar: `http://localhost:5000/api/salud` responde `"estado":"ok"` y `http://localhost:4200` muestra el login. Si `npm run dev` da `EADDRINUSE :::5000`, ya hay un backend encendido: no repetirlo.

Otros comandos: `npm run diccionario` (backend: regenera el diccionario de datos en `DOCUMENTACION_SISTEMA.md`), `npx tsc --noEmit` (backend) y `npx ng build` (frontend) para comprobar que compilan.

## 4. Usuarios de prueba (datos ficticios, están en las migraciones)

| Rol | Usuario | Contraseña / acceso | Para qué sirve |
|---|---|---|---|
| Administrador | `admin@legadoseguro.pe` | `Admin2026!` | Usuarios, planes (precio y límite de herederos), auditoría, catálogo de documentos y monitoreo a pedido |

El correo original de Hugo era `heredero.demo@example.com` (dominio de ejemplo: no recibe correos). Para volver a él o reiniciar la demo: ver `docs/herramientas/README.md` (`reset-demo.ts`). Cambiar estas contraseñas antes de desplegar.

El 29/11/2026 se depuraron los datos de prueba: solo quedan estos usuarios, sin pagos, suscripciones (Carlos y Rosa están en el plan Básico), alertas ni auditoría, y los correlativos de boleta y factura empiezan de nuevo en 1. El respaldo previo está en `ia/respaldos/` (carpeta privada, no se sube a GitHub).

El 30/11/2026 se depuraron otra vez (respaldo en `ia/respaldos/respaldo_2026-11-30_antes_de_depurar.json`, script `ia/scripts-pruebas/depurar-2026-11-30.js`): quedan las cuatro cuentas con sus activos, reglas y planes, y se borraron todos los herederos (incluido Hugo), procesos, mensajes, cajas, validadores, reportes de fallecimiento, pagos, reclamos, notificaciones, auditoría, dispositivos push y códigos. La numeración de boletas y facturas volvió a empezar. Para la prueba se usarán correos distintos para cada heredero.

**El 01/12/2026 quedó solo el administrador** (respaldo en `ia/respaldos/respaldo_2026-12-01_antes_de_dejar_solo_admin.json`, script `ia/scripts-pruebas/dejar-solo-admin.js`): se borraron las cuentas de Carlos, Rosa y Joseph con todos sus datos, para probar el sistema desde cero creando cuentas nuevas. Los catálogos no se tocaron. Los scripts que usaban a Carlos o a Rosa (`docs/herramientas/capturas-app.js`, `ia/scripts-pruebas/flujo3.js`) necesitan una cuenta de prueba nueva antes de volver a usarse; las tres baterías de `prueba-*.js` crean y borran su propio usuario, así que siguen funcionando.

## 5. Qué hace el sistema (módulos terminados)

- **Registro y sesión:** DNI validado en RENIEC, código de 6 dígitos por correo (hash, 10 min, 5 intentos, un solo uso), recuperación de contraseña, JWT de 8 h (4 h para el heredero, con un token distinto que no sirve en pantallas del propietario).
- **Activos:** tipo, banco, monto opcional con historial, tarjetas (solo últimos 4 dígitos), descripción e indicaciones cifradas.
- **Herederos:** verificación del correo con código **opcional**; sin código queda **pendiente de validar** (`beneficiario.correo_verificado = false`, "designación reservada") con etiqueta roja, recordatorio fijo en el Dashboard y tarjeta en Reportes. Límite de herederos según el plan (Básico gratis: 1; Premium S/ 9.90: 2; Familiar S/ 19.90: ilimitado), configurable por el administrador. El pendiente cuenta para el límite.
- **Reglas y procesos:** días de inactividad, confirmaciones mínimas, espera final y validador; el monitoreo (al arrancar y cada hora) envía una alerta con plazo de gracia y abre el proceso; el propietario puede cancelarlo.
- **Portal del heredero** (`/portal`): ingreso por código; checklist de documentos según el tipo de activo; solicitud de liberación con tres verificaciones: (1) código, (2) DNI (al validarlo, el heredero deja de estar pendiente y recién ve quién lo designó), (3) selfie. Luego confirma u objeta, espera y se libera con entregas.
- **Selfie (Ley 29733):** texto de consentimiento con casilla antes de poder tomarla (el backend también lo exige: 400 si falta); se guarda cifrada con fecha e IP del consentimiento (`verificacion_beneficiario.fecha_consentimiento`, `ip_consentimiento`); el heredero puede **eliminar la foto** (borra también el consentimiento) hasta que confirma; el navegador revisa con MediaPipe que haya **un solo rostro, centrado y de buen tamaño** (rechaza animales y varias personas). Esa revisión depende de descargar el modelo por internet y no la valida el backend.
- **Suscripción, dashboard, reportes, historial, administración, perfil.**
- **Protecciones:** pedidos de un mismo usuario atendidos en fila, botón desactivado contra el doble clic, índice único de DNI por propietario, límite de pedidos por minuto (429) en rutas públicas, auditoría con IP, `trust proxy` configurable (`TRUST_PROXY`).

## 6. Documentación del proyecto

| Archivo | Contenido |
|---|---|
| `MANUAL_CONSTRUCCION.md` | **Fuente única del manual** (tutorial replicable con el formato obligatorio del curso). Secciones 1 a 17 del esquema; procedimientos `:::paso`. |
| `MANUAL_CONSTRUCCION_v7.docx` | Word generado (último). Nunca se edita a mano: se regenera con un nombre nuevo |
| `DOCUMENTACION_SISTEMA.md` | Documento técnico dinámico (requisitos, diccionario de datos generado desde la base, pruebas P-01 a P-67, errores, cierre) |
| `AVANCES.md` | Bitácora cronológica y próximos pasos |
| `docs/capturas/` | Capturas y diagramas del manual (`LEEME.md` lista el patrón de nombres) |
| `docs/herramientas/` | Generadores del Word, de los diagramas y de las capturas (ver su `README.md`) |

**Reglas del manual (obligatorias):** cada procedimiento es una tabla de 10 filas (Paso, Objetivo, Acción, Comando/código, Explicación, Evidencia, Resultado esperado, Error frecuente, Solución, Verificación); Times New Roman, párrafos de 10 pt justificados, interlineado 1,15, tablas y código a 9 pt, Título 1 de 12 pt y Título 2 de 11 pt (estilo APA 7); figuras y tablas numeradas; **referencias APA con año, nunca "s. f."** (2026, y 2026a/2026b si hay dos del mismo autor). Los resultados de terminal y de base de datos deben ser **reales**; no se simulan capturas que parezcan tomadas por la autora. Cuando cambia el sistema, el cambio se refleja **de forma retroactiva** en el procedimiento original del manual (no solo al final), y se actualizan pruebas, requisitos, `AVANCES.md` y `DOCUMENTACION_SISTEMA.md`.

## 7. Estado de Git

- Remoto `origin` = el repositorio de GitHub. En el equipo original, `master` estaba **5 commits por delante** de `origin/master`, más cambios sin confirmar (selfie con consentimiento y eliminación, revisión de rostro, `TRUST_PROXY`, manual v7, herramientas). **Falta hacer `git push`.**
- Si se lleva el proyecto en un zip (con la carpeta `.git`), el historial va incluido; el `.env` y `node_modules` no.

## 8. Pendientes y mejoras (al 30/11/2026)

**Hecho:** todos los módulos; despliegue en Vercel (https://legadoseguro.vercel.app, sección 12); pagos con Niubiz en el ambiente de pruebas, comprobante en PDF y por correo; planes administrables; bandejas del administrador (pagos, reclamos, fallecimientos); validador externo; reporte de fallecimiento; retiro del consentimiento; Mi perfil documentado; y las mejoras M1, M2, M3, M4, M5, M7, M8, M9, M10, M11 y M12 (M13 configurada en el sitio); diseño para celular (menú hamburguesa, tablas como tarjetas, botones con ícono) y una sola escala de letra (30/11/2026).

**Pendiente:**
1. **Seguridad:** seguir el plan de contingencia del manual (sección 10.5, paso 10.5.2) para cambiar la contraseña de la base de Supabase, la contraseña de aplicación de Gmail y las contraseñas de los usuarios de prueba (se compartieron durante el desarrollo); al cambiarlas, actualizar `backend/.env` y las variables de Vercel y volver a desplegar.
2. **Abrir las redes sociales** con la guía `docs/marca/LEEME.md`.
3. **M6 · Idiomas** (inglés): traducir todas las pantallas.
4. Sugerir el dominio correcto si el correo del heredero está mal escrito; herramienta del administrador para corregir correos; línea de recordatorio en los correos.
5. Pruebas automáticas con `npm test` (hoy se corren con los scripts de `ia/scripts-pruebas/` y con `curl`).
6. ~~**Objeciones sin propietario**~~ **Hecho el 01/12/2026** (manual 7.22, RF-17, P-142 a P-149): pestaña **Objeciones** en Administración; el administrador la desestima (el proceso continúa) o cancela el proceso, con motivo, auditoría y aviso a los herederos. Prueba: `docs/herramientas/prueba-objeciones-admin.ts` (14 de 14). A futuro, que la decida el validador externo.
7. ~~**Evidencia de la notificación en el celular**~~ **Hecho el 01/12/2026**: capturas `m9_prueba_celular.png` y `m9_notificacion_celular.png` (Android, Chrome, sitio publicado) en el manual 7.21.2.
8. ~~**Membresías (planes de pago)**~~ **Hecho el 02/12/2026** (manual 7.23, RF-10, P-150 a P-159; migración 031): cada pago cubre un mes; avisos 3 días antes y el día del vencimiento; 7 días de gracia y luego plan Básico sin cortar el acceso ni borrar herederos; la falta de pago no detiene la liberación; botones Renovar, Cancelar membresía y Reanudar; Adelantar membresía (demo) en Administración; términos 1.2. Prueba `docs/herramientas/prueba-membresias.ts`: 27 de 27. Pendiente a futuro: cobro automático mensual (requiere afiliar el comercio a pagos recurrentes en Niubiz). **Mejora a futuro (decidido el 02/12/2026 dejarla para después):** hoy, al pasar al Básico, todos los herederos ya designados siguen recibiendo el legado, así que alguien podría pagar un mes, designar varios y no renovar. Regla propuesta: los herederos que pasan del límite quedan **en pausa** (no se borran, no reciben avisos ni el legado y se reactivan al volver a pagar) **solo si el titular entró a su cuenta después de que su plan terminó** (está vivo y decidió no pagar). Si no volvió a entrar, puede haber fallecido: se conserva el plan como estaba para no perjudicar a su familia. El monitoreo de inactividad sigue en el Básico, y cancelar no cuenta como inactividad (para cancelar hay que iniciar sesión).
9. El paquete inicial de Angular pasa el presupuesto de 500 kB (advertencia de `ng build`, no es un error).
10. **Caja con llave compartida (M7), decidido el 02/12/2026 dejarla así:** hoy los herederos se juntan y **uno escribe todas las partes** en su navegador; el servidor nunca guarda las partes (solo huellas), por eso ni el sistema ni quien robe la base puede abrirla. Que cada heredero suba su parte desde su portal obligaría al servidor a guardarlas y él mismo podría abrir la caja. **Mejora a futuro (Integrador):** buzón cifrado entre herederos: cada heredero genera un par de llaves en su navegador al validarse; el titular cifra la parte de cada uno con su llave pública, y cada heredero deposita su parte cifrada para el que completa la caja, que la abre en su navegador. Así cada uno sube la suya sin que el servidor pueda abrirla. Se mejoró el texto del portal para explicar que una sola persona escribe todas las partes.

**Fuera del alcance del proyecto académico:** comparar la selfie con la foto del DNI y prueba de vida (proveedor externo de biometría); cobro real con Niubiz (afiliar el comercio y certificar); comprobantes válidos ante la SUNAT (operador OSE); logo oficial de Visa; revisión de los textos por un abogado; inscripción del banco de datos personales; dominio propio.

## 9. Cómo se trabaja con la autora (preferencias)

- Idioma **español**, respuestas breves; "haz" o "procede" = implementar **y verificar**, luego informar al final.
- Código simple, limpio y **seguro**, alineado con la base de datos, **sin código muerto** ni basura; reutilizar lo existente.
- No ocultar problemas ni inventar resultados: si algo no se probó, decirlo.
- Los secretos (contraseñas, tokens, claves) se ocultan en capturas y no se repiten en respuestas.
- Los Word generados llevan un nombre nuevo cada vez; ella los abre y revisa. Pulsar F9 en el índice al abrirlos.
- Las decisiones se le plantean con una recomendación clara; los cambios de datos de la demo se avisan.

## 10. Prompt para continuar en otra sesión de Claude

> Estoy continuando el proyecto LegadoSeguro (Angular + Express + Supabase). Lee `docs/TRASLADO.md`, `AVANCES.md` y `docs/herramientas/README.md` antes de empezar. Trabaja en español, con respuestas breves, código simple y seguro, sin código muerto, y refleja cada cambio de forma retroactiva en `MANUAL_CONSTRUCCION.md`. El Word se genera con `docs/herramientas/generar-word.js` con un nombre nuevo. Lo siguiente por hacer es: (aquí tu pedido).
