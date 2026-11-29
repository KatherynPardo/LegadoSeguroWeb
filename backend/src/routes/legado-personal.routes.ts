import { Router } from 'express';
import {
  borrarCaja, borrarMensaje, obtenerCajas, obtenerMensaje, obtenerMensajes, registrarCaja, registrarMensaje
} from '../controllers/legado-personal.controller';

// Mensajes póstumos (M8) y cajas cifradas con llave compartida (M7). Se monta con sesión de propietario.
const router = Router();

router.get('/mensajes', obtenerMensajes);         // GET /api/legado/mensajes
router.post('/mensajes', registrarMensaje);       // POST /api/legado/mensajes
router.get('/mensajes/:id', obtenerMensaje);      // GET /api/legado/mensajes/:id (con el contenido descifrado)
router.delete('/mensajes/:id', borrarMensaje);    // DELETE /api/legado/mensajes/:id
router.get('/cajas', obtenerCajas);               // GET /api/legado/cajas
router.post('/cajas', registrarCaja);             // POST /api/legado/cajas (llega ya cifrada desde el navegador)
router.delete('/cajas/:id', borrarCaja);          // DELETE /api/legado/cajas/:id

export default router;
