import { Router } from 'express';
import { desuscribirPropietario, probarPropietario, suscribirPropietario, verClave } from '../controllers/push.controller';
import { verificarToken } from '../middlewares/auth.middleware';
import { limitarPorMinuto } from '../middlewares/limite.middleware';

// Notificaciones push de la app instalable (M9) para el propietario
const router = Router();

router.get('/clave', verClave);                                                         // GET /api/notificaciones/clave (pública)
router.post('/suscripcion', verificarToken, suscribirPropietario);                      // activar en este dispositivo
router.delete('/suscripcion', verificarToken, desuscribirPropietario);                  // desactivar en este dispositivo
router.post('/prueba', verificarToken, limitarPorMinuto(3), probarPropietario);        // enviar una notificación de prueba

export default router;
