# Propuesta de mejoras de LegadoSeguro (borrador)

**Autora:** Katheryn Pardo Acosta · **Curso:** JavaScript Avanzado (UTP) · **Ciclo:** VI, 2026-02 · **Fecha:** 30/11/2026

## 1. Resumen

**LegadoSeguro** es una plataforma web donde una persona registra sus activos digitales, designa herederos y define una regla para entregarlos solo cuando corresponde. Este borrador resume las **trece mejoras** propuestas para el sistema, ordenadas de mayor a menor impacto. Al 30/11/2026 hay **once implementadas y probadas** (M1, M2, M3, M4, M5, M7, M8, M9, M10, M11 y M12), una configurada (M13: correo, redes y datos del comercio en el sitio; faltan abrir las cuentas) y una propuesta (M6, idiomas). El sistema está publicado en https://legadoseguro.vercel.app. Cada una se muestra con una **captura real**, si ya funciona, o con un **boceto de diseño**, si todavía es una propuesta. El impacto es una valoración de la autora, no una medición.

![Mapa de las trece mejoras, ordenadas por impacto](docs/capturas/mejoras-0_mapa.png)

## 2. Mejoras implementadas

### 2.1 M5 · Accesibilidad e inclusión

**Qué es.** Un botón flotante, disponible en todas las pantallas, para que más personas puedan usar el sistema: **modo oscuro**, **letra del 100 % al 150 %**, **alto contraste**, enlace "Saltar al contenido" con el teclado y **lectura en voz alta** de la pantalla (Mozilla Developer Network, 2026c).

**Cómo está.** Funciona y se probó en el navegador. La accesibilidad medida con Lighthouse es **100** en el landing, el inicio de sesión y el registro. Falta probarlo con un lector de pantalla real, revisar las pantallas con sesión y ofrecer una alternativa a la selfie para personas ciegas. No garantiza cumplir WCAG (World Wide Web Consortium, 2018).

![Captura real: modo oscuro con el panel de accesibilidad abierto](docs/capturas/mejora-5_modo_oscuro.png)

![Captura real: pantalla de reglas con la letra al 150 %](docs/capturas/mejora-5_letra_grande.png)

### 2.2 M3 · Sugerencia inteligente de días de inactividad

**Qué es.** En la pantalla de reglas, el sistema sugiere cuántos días de inactividad conviene según los ingresos reales del propietario: toma el percentil 90 de los días entre ingresos, lo multiplica por 3 y lo sube al siguiente plazo habitual. Con poco historial, propone 90 días y lo avisa.

**Cómo está.** Funciona y las pruebas aprobaron. Es estadística explicable, **no aprendizaje automático**, porque hoy no hay datos suficientes para entrenar un modelo. La captura usa datos de demostración.

![Captura real: sugerencia de 30 días en la pantalla de reglas](docs/capturas/mejora-3_sugerencia.png)

### 2.3 M2 · Asistente virtual de orientación

**Qué es.** Un botón flotante con un chat que responde con la guía del propio sistema, sin enviar datos personales a terceros ni guardar las preguntas. Si no encuentra una respuesta, ofrece los temas disponibles en lugar de inventar. Siempre aclara que es orientación general y no reemplaza a un abogado. Se busca con la búsqueda de texto completo de PostgreSQL en español (PostgreSQL Global Development Group, 2026).

**Cómo está.** Funciona y se probó: la guía tiene **12 temas** (qué es el sistema, activos, herederos, inactividad, cancelación, datos, selfie, identidad, documentos, planes y testamento), en 12 preguntas de prueba, las 10 que tenían tema encontraron el esperado y las 2 sin relación no inventaron respuesta, y el límite de 10 preguntas por minuto responde 429 desde la pregunta 11. La accesibilidad del landing sigue en 100 con el asistente. Falta que un abogado revise los textos de la guía.

![Captura real: el asistente virtual responde en el landing](docs/capturas/mejora-2_asistente.png)

### 2.4 M12 · Términos y condiciones, privacidad y libro de reclamaciones

**Qué es.** Las páginas legales que exige vender en línea. **Términos y condiciones** en español e inglés, que se muestran dentro de la compra, en la pantalla Suscripción, con una casilla de aceptación que hay que marcar antes de pagar; el backend también lo exige y deja constancia de la versión aceptada y de la IP. **Política de privacidad** según la Ley N.° 29733 (Congreso de la República del Perú, 2011) y un **libro de reclamaciones virtual** (Congreso de la República del Perú, 2010): una hoja de reclamo o queja que recibe un código (por ejemplo LR-2026-000001), se guarda en la base y se copia por correo cuando el envío de correos está configurado. Los tres están enlazados en el pie del landing.

**Cómo está.** Funciona y se probó: el cobro se bloquea sin aceptar los términos (400) y se desbloquea al aceptarlos; el libro registra la hoja, valida los datos y responde 429 desde la cuarta hoja en un minuto; la accesibilidad de Lighthouse es 100 en las tres páginas. Desde el 29/11/2026 el administrador ve y responde las hojas en la pestaña **Reclamos** (con el plazo de 15 días hábiles y la respuesta por correo), y el comprobante de compra llega por correo con el PDF adjunto. Los datos de contacto y un RUC ficticio (20999999999, proyecto académico) ya figuran en los textos. Falta la **revisión de un abogado**.

![Captura real: términos y condiciones dentro de la pantalla Suscripción, con la casilla de aceptación](docs/capturas/mejora-12_suscripcion_terminos.png)

![Captura real: página de términos y condiciones](docs/capturas/mejora-12_terminos.png)

![Captura real: hoja del libro de reclamaciones](docs/capturas/mejora-12_reclamaciones.png)

![Captura real: hoja registrada con su código](docs/capturas/mejora-12_reclamacion_registrada.png)

### 2.5 M1 · Landing page pública

**Qué es.** La página de inicio del sistema: qué es LegadoSeguro, cómo funciona, cómo protege los datos, los planes con su precio real y el contacto. Quien ya tiene sesión va directo a su dashboard.

**Cómo está.** Funciona, es responsive y su accesibilidad es 100. Desde el 29/11/2026 el pie muestra el contacto de la marca (correo Gmail con alias, teléfono, soporte por WhatsApp y dirección), las redes sociales y el RUC ficticio del proyecto. Falta el logo oficial de Visa.

![Captura real: inicio del landing page](docs/capturas/mejora-1_landing_inicio.png)

### 2.6 M4 · Pago de los planes con Niubiz

**Qué es.** Cobro de los planes de pago con tarjeta mediante el formulario Pago Web de Niubiz (VisaNet Perú, 2025). El monto sale siempre de la base, el plan solo se activa con una autorización aprobada y cada pedido se procesa una sola vez.

**Cómo está.** Funciona en el ambiente de pruebas de Niubiz: pagos aprobados y rechazados con sus tarjetas de prueba, boleta o factura en PDF (de demostración) que también llega por correo, y la pestaña **Pagos** del administrador. Los planes (Básico gratis, Premium S/ 9.90 y Familiar S/ 19.90) se administran desde el panel. El cobro real requiere afiliar el comercio y certificarlo.

![Captura real: ventana de pago exitoso con la boleta](docs/capturas/niubiz_resultado_aprobado.png)

### 2.7 M7 · Llave compartida entre herederos

**Qué es.** El propietario guarda un secreto (por ejemplo, la clave maestra de su gestor de contraseñas) en una **caja cifrada en su propio navegador** con la Web Crypto API (Mozilla Developer Network, 2026b). La llave se parte con el esquema de Shamir (1979) en una parte por heredero, y solo k de ellos juntos pueden abrirla. Lleva la regla "k de N confirmaciones" a la criptografía.

**Cómo está.** Prototipo funcionando y probado en Chrome. Se usa una librería con auditorías independientes (Privy, 2026), sin inventar criptografía. El servidor guarda solo el texto cifrado y la huella SHA-256 de cada parte: **ni LegadoSeguro ni quien robe la base puede abrir la caja**. Las partes se muestran una sola vez para imprimirlas. Al liberarse el legado, el heredero escribe las partes en su portal y la caja se abre en su navegador, que avisa si una parte está mal escrita. Riesgo declarado: si se pierden demasiadas partes, no hay recuperación.

![Captura real: partes de la llave generadas en el navegador](docs/capturas/mejora-7_partes.png)

![Captura real: la caja abierta en el portal del heredero](docs/capturas/mejora-7_abierta.png)

### 2.8 M8 · Mensaje póstumo

**Qué es.** El propietario escribe una carta o graba un audio con la MediaRecorder API (Mozilla Developer Network, 2026a), para todos sus herederos o para uno. Se guarda cifrado y se entrega junto con los activos al liberarse el legado.

**Cómo está.** Funciona: carta de hasta 5000 caracteres o audio de hasta 90 segundos, cifrados con AES-256-GCM. Solo lo recibe el heredero que confirmó su participación. El video queda para después, porque pesa más.

![Captura real: pantalla Mensajes y llave](docs/capturas/mejora-8_mensajes.png)

### 2.9 M10 · Verificación "sigo aquí" con un clic

**Qué es.** La alerta de inactividad trae un enlace de un solo uso, que vence con el plazo, para confirmar que el propietario está bien sin iniciar sesión. Se guarda solo la huella del enlace.

**Cómo está.** Funciona: el enlace abre una página con el botón **Sí, sigo aquí** (abrirlo no lo gasta, porque algunos correos revisan los enlaces solos). Al confirmar, la alerta se resuelve y se reinicia el contador. Se probaron los enlaces inválidos, vencidos y repetidos.

![Captura real: página "¿Sigues ahí?"](docs/capturas/mejora-10_sigo_aqui.png)

### 2.10 M11 · Tarjeta de emergencia con código QR

**Qué es.** Una hoja imprimible con las instrucciones para el heredero y un código QR que lleva al portal. No contiene datos sensibles.

**Cómo está.** Funciona desde **Mis Herederos → Tarjeta de emergencia**; al imprimir sale solo la hoja. El QR apunta al portal del sitio publicado (https://legadoseguro.vercel.app/portal).

![Captura real: tarjeta de emergencia](docs/capturas/mejora-11_tarjeta.png)

### 2.11 M9 · App instalable (PWA) con avisos

**Qué es.** El sistema se instala en el celular o la computadora como una aplicación, desde el navegador y sin Play Store, y envía **notificaciones push** aunque esté cerrada (Angular, 2026): la alerta de inactividad ("¿Sigues ahí?", que abre directamente la página para confirmar) y los avisos del proceso a propietarios y herederos.

**Cómo está.** Funciona con HTTPS, en el sitio publicado. El propietario y el heredero activan los avisos con un botón; el servidor guarda el dispositivo y firma cada aviso con claves VAPID. Para la demo, el administrador tiene **Simular inactividad**, que envía al instante la alerta a los dispositivos del propietario elegido sin cambiar fechas en la base. Se probó el envío con el servicio de push de Google. En iPhone hay que agregar primero la app a la pantalla de inicio (iOS 16.4 o superior).

![Captura real: recuadro de Administración para simular la inactividad en la demo](docs/capturas/m9_demo_simular.png)

## 3. Mejoras propuestas

### 3.1 M6 · Idiomas

**Qué es.** Un selector de idioma que recuerda la elección. Se empieza por el **inglés** en el landing, el inicio de sesión y el portal del heredero; el portugués queda para después, y el quechua aportaría un valor distinto, pero su traducción debe revisarla un hablante. Los textos legales traducidos son solo informativos.

![Boceto del landing en inglés con el selector de idioma](docs/capturas/mejora-6_boceto_idiomas.png)

### 3.2 M13 · Identidad de marca: redes sociales y correos institucionales

**Qué es.** Un dominio propio, correos por función (soporte, contacto, privacidad, legal, facturación y otros) y perfiles en Facebook, Instagram, X, LinkedIn y TikTok con la identidad del sistema: azul y dorado, con turquesa, coral y crema como apoyos con una función. El coral es el único acento fuerte, solo para botones de acción, y se oscureció para que el texto blanco tenga buen contraste. Son bocetos de diseño: los nombres de usuario deben comprobarse en cada red.

**Cómo está (29/11/2026).** Configurado sin costo: una cuenta Gmail de la marca (legadoseguroweb@gmail.com) con **alias "+"** por función (contacto, soporte, privacidad y facturación), que el sitio ya muestra; un correo de empresa con dominio propio requiere pagar el dominio y Google Workspace. Las redes usan el mismo nombre de usuario (legadoseguro.pe; en X, legadoseguro_pe) y el pie del landing ya enlaza a las cinco. La foto de perfil y las portadas de Facebook, LinkedIn y X están en `docs/marca/`, con la guía para abrir cada cuenta. La cuenta Gmail ya está creada; falta abrir las redes y comprobar que los nombres estén libres.

![Captura real: pie del landing con el contacto, las redes y el RUC](docs/capturas/mejora-13_pie.png)

![Paleta de color de las redes sociales](docs/capturas/redes-7_paleta.png)

![Boceto del perfil de LegadoSeguro en Facebook](docs/capturas/redes-1_facebook.png)

![Boceto del perfil de LegadoSeguro en Instagram](docs/capturas/redes-2_instagram.png)

![Boceto del perfil de LegadoSeguro en X](docs/capturas/redes-3_x.png)

![Boceto de la página de empresa de LegadoSeguro en LinkedIn](docs/capturas/redes-4_linkedin.png)

![Boceto del perfil de LegadoSeguro en TikTok](docs/capturas/redes-5_tiktok.png)

![Boceto de la publicación tipo de 1080 por 1080 píxeles](docs/capturas/redes-6_publicacion_tipo.png)

## 4. Cronograma

Tabla: Cronograma real
| Fecha | Qué se hizo |
|---|---|
| Lunes 23 y martes 24/11 | M3, M1, M5, M2 y M12 implementadas y probadas; M4 probada en el ambiente de pruebas de Niubiz |
| Del 25 al 28/11 | Boleta y factura en PDF, correlativos sin saltos, manual y capturas |
| Domingo 29/11 | Planes administrables, bandejas del administrador (pagos, reclamos, fallecimientos), validador externo, comprobante por correo; M7, M8, M10 y M11 implementadas y probadas de punta a punta |
| Domingo 29/11 (noche) | Despliegue en Vercel; M13 configurada; M9 implementada |
| Lunes 30/11 | Diseño para celular (menú hamburguesa, tablas como tarjetas, botones con ícono), escala de letra y jerarquía visual; arreglo de conexiones a la base en Vercel; datos de prueba depurados para la prueba desde cero |
| Martes 01/12 | Exposición y prueba del sistema desde cero |
| Después de la exposición | M6 (idiomas) y abrir las redes sociales |

## Referencias

ref: Angular. (2026). *Angular documentation*. https://angular.dev
ref: Congreso de la República del Perú. (2010). *Ley N.° 29571, Código de Protección y Defensa del Consumidor*.
ref: Congreso de la República del Perú. (2011). *Ley N.° 29733, Ley de Protección de Datos Personales*.
ref: Mozilla Developer Network. (2026a). *MediaRecorder API*. https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder_API
ref: Mozilla Developer Network. (2026b). *Web Crypto API*. https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API
ref: Mozilla Developer Network. (2026c). *Web Speech API*. https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API
ref: PostgreSQL Global Development Group. (2026). *PostgreSQL documentation: Full text search*. https://www.postgresql.org/docs/current/textsearch.html
ref: Privy. (2026). *shamir-secret-sharing* (versión 0.0.4) [Software]. GitHub. https://github.com/privy-io/shamir-secret-sharing
ref: Shamir, A. (1979). How to share a secret. *Communications of the ACM, 22*(11), 612-613. https://doi.org/10.1145/359168.359176
ref: VisaNet Perú. (2025). *Documento de integración: Formulario "Pago Web" (versión 6.0)* [Documento PDF]. Niubiz.
ref: World Wide Web Consortium. (2018). *Web Content Accessibility Guidelines (WCAG) 2.1*. https://www.w3.org/TR/WCAG21/
