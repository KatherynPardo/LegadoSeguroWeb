import { Router } from 'express';
import { configurarRegla, verRegla, verSugerencia } from '../controllers/regla.controller';
import { registrarValidador, verValidador } from '../controllers/validador.controller';

const router = Router();

router.get('/', verRegla);                  // GET /api/reglas
router.get('/sugerencia', verSugerencia);   // GET /api/reglas/sugerencia
router.put('/', configurarRegla);   // PUT /api/reglas
router.get('/validador', verValidador);         // GET /api/reglas/validador
router.put('/validador', registrarValidador);   // PUT /api/reglas/validador

export default router;
