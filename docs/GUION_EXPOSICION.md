# Guion de la exposición y de la demostración de LegadoSeguro

**Autora:** Katheryn Pardo Acosta · **Curso:** JavaScript Avanzado (UTP) · **Exposición:** martes 01/12/2026

Este documento es de apoyo para la exposición: qué preparar antes, qué mostrar en la demostración, cómo explicar el cifrado y qué responder a las preguntas probables del docente. El docente anunció que el sistema se probará **desde cero, creando cuentas**, así que la demostración usa el sitio publicado (https://legadoseguro.vercel.app) y no datos preparados.

## 1. Antes de empezar (30 minutos antes)

Tabla: Lista de verificación previa
| N.° | Qué revisar | Cómo |
|---|---|---|
| 1 | El sitio responde | Abrir https://legadoseguro.vercel.app/api/salud: debe decir `"estado":"ok"` |
| 2 | Celular listo | Batería cargada, datos o wifi, la app instalada y las notificaciones permitidas para el sitio |
| 3 | Correos a mano | Un Gmail para la cuenta nueva y **otro distinto** para el heredero; abiertos en el celular o en otra pestaña. Hotmail y Outlook mandan los correos a Correo no deseado |
| 4 | Navegadores | Una ventana normal (propietario), una de incógnito (heredero) y otra (administrador), para no mezclar sesiones |
| 5 | Datos del heredero | El DNI real de la persona que hará de heredero (se valida en RENIEC) y su correo |
| 6 | Pago de prueba (opcional) | Tarjeta 4919 1481 0785 9067, vencimiento 12/30, CVV 123, correo accept@cybersource.com (ambiente de pruebas: no cobra dinero) |
| 7 | Presentación | Abierta en modo presentación; las notas de cada diapositiva tienen lo que hay que decir |
| 8 | Plan B | Si falla el internet del aula: datos del celular como punto de acceso. Si falla el sitio: el sistema en local (`npm run dev` en `backend` y `ng serve` en `frontend`) |

## 2. Tiempos de la exposición (15 a 20 minutos)

Tabla: Tiempo por bloque
| Bloque | Diapositivas | Tiempo |
|---|---|---|
| Problema y solución | 1 a 4 | 3 min |
| Arquitectura, flujo y seguridad | 5 a 8 | 4 min |
| Mejoras, pantallas, celular y pagos | 9 a 12 | 4 min |
| Pruebas y despliegue | 13 y 14 | 2 min |
| Demostración en vivo | 15 | 6 a 8 min |
| Conclusiones y preguntas | 16 y 17 | 2 min |

Como la demostración la haces sola, conviene dejar abiertas antes de empezar las tres ventanas (propietario, heredero en incógnito y administrador) y el correo del heredero, para no perder tiempo cambiando de sesión.

## 3. Demostración en vivo, paso a paso

Tabla: Pasos de la demostración
| Paso | Qué se hace | Qué se dice | Resultado esperado |
|---|---|---|---|
| 1 | En la portada, pulsar **Crear cuenta**: DNI, buscar, correo y contraseña | "El DNI se valida con RENIEC: los nombres se llenan solos" | Llega un código de 6 dígitos al correo (si no, revisar Spam) |
| 2 | Escribir el código e iniciar sesión | "El código vence en 10 minutos y admite 5 intentos" | Se abre el Dashboard con la salud del legado en 0 |
| 3 | **Mis Activos → + Nuevo Activo**: por ejemplo, "Gmail personal" con indicaciones | "Las indicaciones se guardan cifradas con AES-256-GCM" | El activo aparece en la lista |
| 4 | **Mis Herederos → + Designar Beneficiario**: DNI, correo distinto, marcar **Avisar ahora** | "Puede quedar reservado o verificarse con un código" | El heredero aparece y recibe el activo asignado |
| 5 | **Reglas de Liberación**: aceptar la sugerencia o elegir días; guardar | "La sugerencia sale de los ingresos reales, con estadística explicable" | Regla activa |
| 6 | En el **Dashboard**, pulsar **Activar notificaciones** (y **Enviar prueba**) | "Es una PWA: se instala sin Play Store" | Llega la notificación de prueba al celular |
| 7 | Como administrador: **Administración → Monitoreo → Simular inactividad (demo)**, elegir la cuenta nueva | "Simula que pasaron los días de la regla, sin cambiar fechas en la base" | Llega "¿Sigues ahí?" por correo y como notificación |
| 8 | Tocar la notificación o el botón del correo y confirmar | "Un clic, sin contraseña; el enlace es de un solo uso" | "Confirmamos que estás bien"; la alerta queda resuelta |
| 9 | Repetir la simulación y, en la lista de alertas, pulsar **Adelantar plazo** y luego **Ejecutar monitoreo ahora** | "Así se ve qué pasa si el titular no responde" | Se abre el proceso de liberación y se avisa al heredero |
| 10 | En incógnito, **/portal**: correo del heredero y su código | "El heredero no tiene contraseña" | Ve el proceso y su checklist de documentos |
| 11 | Validar el DNI, aceptar el consentimiento y tomarse la selfie; confirmar | "Sin consentimiento expreso no se guarda la foto (Ley N.° 29733)" | La confirmación queda registrada |
| 12 | Administración → Monitoreo → **Procesos en la espera final**: **Adelantar espera (prueba)** y luego **Ejecutar monitoreo ahora** | "La espera final dura los días de la regla; para la demo la adelanto" | El proceso queda LIBERADO y los herederos reciben el aviso |
| 13 | En el portal del heredero, recargar | "Ahora sí ve lo que recibe: el activo, sus indicaciones, la carta y la caja con llave compartida" | Aparecen las entregas |
| 14 | Administración: **Usuarios**, **Pagos**, **Auditoría** | "Todo queda registrado con usuario, acción, fecha e IP" | Se ven las acciones de la demo |

Para mostrar que el titular puede detenerlo todo, antes del paso 12 se puede cancelar el proceso desde **Procesos** (con la cuenta del propietario); en ese caso no se llega a la liberación. Si sobra tiempo: **Suscripción** con la tarjeta de prueba (boleta en PDF que llega por correo), **Mensajes y llave** (caja cifrada con partes para los herederos) o el modo oscuro y la letra grande del botón de accesibilidad.

## 4. Cómo explicar el cifrado

El sistema protege la información en cinco puntos. La idea para el docente: **cada dato se protege con la técnica que corresponde a lo que hay que hacer con él**.

Tabla: Técnicas de protección según el dato
| Dato | Técnica | Por qué esa |
|---|---|---|
| Contraseñas | bcrypt (10 rondas) | Nunca hace falta leerlas: solo comparar. bcrypt es lento a propósito y agrega una sal, así que no se puede revertir ni probar millones por segundo |
| Descripciones, montos, indicaciones, mensajes y selfies | AES-256-GCM | Hay que poder leerlos después (para mostrarlos al dueño o entregarlos al heredero), así que se cifran con una clave, no con un resumen |
| Códigos de 6 dígitos y enlaces "sigo aquí" | Huella SHA-256 | Solo se comparan; si alguien roba la base, no ve los códigos |
| Caja de secretos (M7) | Web Crypto API + Shamir | Se cifra en el navegador; el servidor nunca tiene la llave |
| Todo lo que viaja | HTTPS | Vercel sirve el sitio y la API cifrados en tránsito |

**AES-256-GCM, explicado paso a paso** (archivo `backend/src/utils/cifrado.ts`):
1. La clave sale de la variable `ENCRYPTION_KEY`, que está solo en `backend/.env` y en Vercel, **nunca en GitHub**. Se pasa por SHA-256 para obtener exactamente 32 bytes (256 bits).
2. Cada vez que se cifra algo se genera un **vector de inicio (IV) al azar de 12 bytes**: el mismo texto cifrado dos veces da resultados distintos.
3. GCM produce además una **etiqueta de autenticación**: si alguien altera un solo byte en la base, al descifrar falla en vez de devolver datos falsos.
4. En la base se guarda `enc:<IV>:<etiqueta>:<texto cifrado>`, todo en base64. En Supabase solo se ve texto ilegible.

```
Texto: "Ahorros 1000"  --(clave de 32 bytes + IV al azar)-->  enc:Ro4VIf2J...:9xQ...:K3m...
                                                             (esto es lo único que ve la base)
```

**La llave compartida (M7), en una frase:** el secreto se cifra en el navegador del propietario, la llave se parte con el esquema de Shamir en una parte por heredero y se necesitan k de N partes para reconstruirla; el servidor solo guarda el texto cifrado y la huella de cada parte, así que **ni el administrador ni quien robe la base pueden abrirla**.

## 5. Preguntas probables del docente

Tabla: Preguntas y respuestas
| Pregunta | Respuesta corta |
|---|---|
| ¿Qué pasa si los atacan y roban los datos? | Hay un plan de contingencia (sección 10.5 del manual). Si roban la base, ven datos de contacto pero no contraseñas, montos, indicaciones, mensajes ni selfies, porque están cifrados y la clave está guardada aparte. Se contiene cambiando todas las claves (cambiar JWT_SECRET cierra todas las sesiones), se investiga con la auditoría y, si se filtró la clave de cifrado, se rota con npm run rotar-clave, que vuelve a cifrar todo en una sola transacción. Después se avisa a la autoridad y a los afectados |
| ¿Qué pasa si el administrador lee la base? | Ve las contraseñas como hash de bcrypt y los datos sensibles como texto cifrado. Sin la `ENCRYPTION_KEY` no puede leerlos, y la caja de M7 no la puede abrir nadie sin las partes de los herederos |
| ¿Y si alguien se hace pasar por heredero? | Necesita el código que llega al correo del heredero, el DNI que registró el propietario y una selfie con consentimiento. Además el titular recibe la alerta y puede cancelar durante la espera final |
| ¿La selfie se compara con la foto del DNI? | No. Eso requiere un proveedor de biometría y prueba de vida, fuera del alcance académico; está declarado como trabajo futuro |
| ¿Cómo sabe el sistema que alguien está inactivo? | Cada inicio de sesión queda en `actividad_usuario`; un monitoreo diario (cron de Vercel) compara la última actividad con los días de la regla |
| ¿Por qué Angular sin zone.js? | Angular 22 trabaja con *signals*: la pantalla se actualiza solo cuando cambia un signal, más rápido y predecible |
| ¿El pago es real? | Es el ambiente de pruebas de Niubiz con sus tarjetas de prueba; para cobrar de verdad hay que afiliar el comercio y certificarlo |
| ¿Por qué Supabase? | Es PostgreSQL administrado: llaves foráneas, restricciones, transacciones y seguridad por fila (RLS), con un plan gratuito |
| ¿Qué fue lo más difícil? | El despliegue: Vercel no carga algunas librerías que solo vienen como módulo ES, y la base se tuvo que usar por el modo transacción (puerto 6543) porque el modo sesión se llenaba |
| ¿Cómo se prueba? | 137 pruebas documentadas en el manual y tres baterías automáticas que crean y borran sus propios datos |

## 6. Si algo falla en vivo

Tabla: Problemas posibles y qué hacer
| Problema | Qué hacer |
|---|---|
| No llega el código | Revisar Spam o Correo no deseado; usar **Reenviar código**; probar con un Gmail |
| RENIEC no encuentra el DNI | Revisar los 8 dígitos; si el servicio no responde, esperar unos segundos y volver a buscar, o probar con otro DNI real |
| No llega la notificación | Revisar que el celular tenga permiso de notificaciones para el sitio y volver a pulsar **Activar notificaciones**; el correo llega igual |
| El sitio no carga | Probar los datos del celular; como última opción, el sistema en local |
| Error al iniciar sesión | Revisar `/api/salud`; si dice que no conecta con la base, esperar un minuto y reintentar |
