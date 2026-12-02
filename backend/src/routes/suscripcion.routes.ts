import { Router } from 'express';
import { cancelar, descargarComprobante, iniciarPagoPlan, reanudar, verResultadoPago, verSuscripcion } from '../controllers/suscripcion.controller';

const router = Router();

router.get('/', verSuscripcion);   // GET /api/suscripcion
router.post('/cancelar', cancelar);    // POST /api/suscripcion/cancelar: no renovar (sigue hasta fin de mes)
router.post('/reanudar', reanudar);    // POST /api/suscripcion/reanudar: deshace la cancelación
router.post('/pago/iniciar', iniciarPagoPlan);          // POST /api/suscripcion/pago/iniciar
router.get('/pago/:numeroPedido', verResultadoPago);    // GET /api/suscripcion/pago/:numeroPedido
router.get('/pago/:numeroPedido/comprobante', descargarComprobante);   // PDF de la boleta o factura

export default router;
