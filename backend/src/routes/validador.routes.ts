import { Router } from 'express';
import { decidir, entrar, pedirCodigo, verSolicitudes } from '../controllers/validador.controller';
import { verificarValidador } from '../middlewares/validador.middleware';
import { limitarPorMinuto } from '../middlewares/limite.middleware';

const router = Router();

// Públicas: así entra el validador externo
router.post('/codigo', limitarPorMinuto(5), pedirCodigo); // POST /api/validador/codigo
router.post('/entrar', limitarPorMinuto(10), entrar);     // POST /api/validador/entrar

// Con sesión de validador
router.get('/solicitudes', verificarValidador, verSolicitudes);             // GET /api/validador/solicitudes
router.post('/solicitudes/:id/decision', verificarValidador, decidir);      // POST /api/validador/solicitudes/:id/decision

export default router;
