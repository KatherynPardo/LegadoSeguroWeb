// Agrupa todas las rutas de la API bajo el prefijo /api (ver app.ts).

import { Router } from 'express';
import { verificarToken } from '../middlewares/auth.middleware';
import saludRoutes from './salud.routes';
import authRoutes from './auth.routes';
import beneficiarioRoutes from './beneficiario.routes';
import activoRoutes from './activo.routes';
import dashboardRoutes from './dashboard.routes';
import tipoActivoRoutes from './tipo-activo.routes';
import perfilRoutes from './perfil.routes';
import reniecRoutes from './reniec.routes';
import reglaRoutes from './regla.routes';
import procesoRoutes from './proceso.routes';
import adminRoutes from './admin.routes';
import entidadRoutes from './entidad.routes';
import historialRoutes from './historial.routes';
import suscripcionRoutes from './suscripcion.routes';
import reporteRoutes from './reporte.routes';
import portalRoutes from './portal.routes';
import validadorRoutes from './validador.routes';
import legadoPersonalRoutes from './legado-personal.routes';
import notificacionesRoutes from './notificaciones.routes';
import pagoRoutes from './pago.routes';
import asistenteRoutes from './asistente.routes';
import reclamoRoutes from './reclamo.routes';
import { confirmar as confirmarSigoAqui } from '../controllers/sigo-aqui.controller';
import { monitoreoPorCron } from '../controllers/admin.controller';
import { limitarPorMinuto } from '../middlewares/limite.middleware';
import { verPlanes } from '../controllers/suscripcion.controller';
import { soloAdmin } from '../middlewares/admin.middleware';

const router = Router();

// Rutas públicas
router.use('/salud', saludRoutes);
router.use('/auth', authRoutes);
router.use('/portal', portalRoutes); // portal del heredero (tiene su propia sesión)
router.use('/validador', validadorRoutes); // portal del validador externo (tiene su propia sesión)

router.use('/pago', pagoRoutes);     // respuesta del formulario de pago de Niubiz
router.get('/planes', verPlanes);    // planes y precios, para la página de inicio
router.use('/asistente', asistenteRoutes); // asistente virtual de orientación
router.use('/reclamos', reclamoRoutes);    // libro de reclamaciones virtual
router.get('/cron/monitoreo', monitoreoPorCron); // cron diario de Vercel (protegido con CRON_SECRET)
router.post('/sigo-aqui', limitarPorMinuto(10), confirmarSigoAqui); // "sigo aquí" desde el correo de alerta (enlace de un solo uso)

// Rutas protegidas: hace falta haber iniciado sesión
router.use('/beneficiarios', verificarToken, beneficiarioRoutes);
router.use('/activos', verificarToken, activoRoutes);
router.use('/dashboard', verificarToken, dashboardRoutes);
router.use('/tipos-activo', verificarToken, tipoActivoRoutes);
router.use('/perfil', verificarToken, perfilRoutes);
router.use('/reniec', verificarToken, reniecRoutes);
router.use('/reglas', verificarToken, reglaRoutes);
router.use('/legado', verificarToken, legadoPersonalRoutes); // mensajes póstumos y llave compartida
router.use('/notificaciones', notificacionesRoutes); // notificaciones push de la app instalable
router.use('/procesos', verificarToken, procesoRoutes);
router.use('/entidades', verificarToken, entidadRoutes);
router.use('/historial', verificarToken, historialRoutes);
router.use('/suscripcion', verificarToken, suscripcionRoutes);
router.use('/reportes', verificarToken, reporteRoutes);

// Solo administradores
router.use('/admin', verificarToken, soloAdmin, adminRoutes);

export default router;
