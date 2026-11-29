# Marca, correos y redes sociales de LegadoSeguro

Guía para abrir las cuentas de la marca (mejora M13). Las cuentas las crea la autora: el sistema ya muestra estas direcciones en la página de inicio, los términos y la política de privacidad (`frontend/src/app/core/legal.ts`). Si un nombre de usuario no está disponible, se cambia ahí, en un solo lugar.

## 1. Correo de la marca (Gmail)

Gmail gratuito solo da direcciones `@gmail.com`: son cuentas personales, no correos de empresa. Un correo corporativo real (`soporte@legadoseguro.pe`) requiere comprar el dominio y un servicio de pago como Google Workspace. Para el proyecto se usa **una sola cuenta Gmail de la marca** con **alias "+"**: todo llega a la misma bandeja y cada alias se puede filtrar.

1. Cuenta de la marca: **legadoseguroweb@gmail.com** (creada el 29/11/2026). Si algún día cambia, se actualiza `GMAIL` en `core/legal.ts`.
2. Activar la verificación en 2 pasos y crear una **contraseña de aplicación** para que el sistema envíe los correos.
3. En `backend/.env` (nunca en el repositorio): `SMTP_USER=legadoseguroweb@gmail.com`, `SMTP_PASS=<contraseña de aplicación>` y `SMTP_FROM=LegadoSeguro <legadoseguroweb@gmail.com>`. Reiniciar el backend.
4. En Gmail, crear un filtro por cada alias (Configuración → Filtros → "Para:") con su etiqueta.

| Alias | Función | Dónde aparece |
|---|---|---|
| `legadoseguroweb+contacto@gmail.com` | Consultas y ventas ("Contáctenos" que pide Niubiz) | Landing, términos |
| `legadoseguroweb+soporte@gmail.com` | Ayuda a usuarios y herederos | Landing |
| `legadoseguroweb+privacidad@gmail.com` | Derechos sobre datos personales (Ley N.° 29733) | Política de privacidad |
| `legadoseguroweb+facturacion@gmail.com` | Pagos y comprobantes | Reservado |
| `legadoseguroweb@gmail.com` | Remitente de los correos automáticos y cuenta dueña de las redes | `SMTP_FROM` |

## 2. Datos del comercio

| Dato | Valor | Nota |
|---|---|---|
| Razón social | LegadoSeguro (proyecto académico UTP) | |
| RUC | 20999999999 | **Ficticio**: es un proyecto académico. Va en `backend/.env` (`COMERCIO_RUC`) y en `core/legal.ts` |
| Teléfono de contacto y ventas | 986 644 464 | |
| Soporte y WhatsApp | 943 637 680 | Enlace `https://wa.me/51943637680` |
| Dirección | Lima, Perú | |

Los teléfonos son personales de la autora y quedan públicos en el sitio y en el repositorio.

## 3. Redes sociales

Mismo nombre de usuario en todas (`legadoseguro.pe`; en X `legadoseguro_pe`, porque no admite puntos), abiertas con la cuenta Gmail de la marca y no con cuentas personales.

| Red | Nombre de usuario | Enlace que ya muestra el sitio | Portada |
|---|---|---|---|
| Facebook (página) | legadoseguro.pe | https://www.facebook.com/legadoseguro.pe | `portada_facebook_1640x624.png` |
| Instagram | legadoseguro.pe | https://www.instagram.com/legadoseguro.pe | — |
| TikTok | legadoseguro.pe | https://www.tiktok.com/@legadoseguro.pe | — |
| LinkedIn (página de empresa) | legadoseguro-pe | https://www.linkedin.com/company/legadoseguro-pe | `portada_linkedin_1584x396.png` |
| X | legadoseguro_pe | https://x.com/legadoseguro_pe | `portada_x_1500x500.png` |

- **Foto de perfil (todas):** `perfil_1080.png` (escudo dorado sobre azul; se ve bien recortada en círculo).
- **Nombre:** LegadoSeguro
- **Categoría:** Servicios de seguridad / Software
- **Biografía:** Tu legado digital, protegido y entregado a quien tú decidas. Testamento digital hecho en Perú.
- **Sitio web:** la dirección pública después del despliegue (por ahora no hay).
- **Contacto público:** legadoseguroweb+contacto@gmail.com · WhatsApp 943 637 680

Los bocetos de cada perfil y la paleta de colores están en `docs/capturas/redes-*.png` y en la propuesta de mejoras (M13).

## 4. Archivos de esta carpeta

| Archivo | Medida | Uso |
|---|---|---|
| `perfil_1080.png` | 1080 × 1080 | Foto de perfil en todas las redes |
| `portada_facebook_1640x624.png` | 1640 × 624 | Portada de la página de Facebook |
| `portada_linkedin_1584x396.png` | 1584 × 396 | Portada de la página de LinkedIn (el texto va a la derecha porque la foto de perfil tapa la esquina izquierda) |
| `portada_x_1500x500.png` | 1500 × 500 | Encabezado de X |
