import { Router } from 'express';
import { editarPassword, editarPerfil, verPerfil, verTarjeta } from '../controllers/perfil.controller';

const router = Router();

router.get('/', verPerfil);                // GET /api/perfil
router.put('/', editarPerfil);             // PUT /api/perfil
router.put('/password', editarPassword);   // PUT /api/perfil/password
router.get('/tarjeta', verTarjeta);        // GET /api/perfil/tarjeta (tarjeta de emergencia con QR)

export default router;
