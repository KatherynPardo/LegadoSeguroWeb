import { Router } from 'express';
import {
  actualizarEstado, obtenerAuditoria, obtenerUsuarios, obtenerAlertas, ejecutarMonitoreoAhora, adelantarVencimiento,
  obtenerProcesosEnEspera, adelantarFinEspera, obtenerObjeciones, resolverObjecion, adelantarVencimientoMembresia
} from '../controllers/admin.controller';
import { obtenerCatalogo, registrarRequisito, modificarRequisito } from '../controllers/documento.controller';
import { descargarComprobanteAdmin, enviarRespuesta, marcarEnProceso, obtenerPagos, obtenerReclamos } from '../controllers/bandeja.controller';
import { aprobar, obtenerReportes, rechazar } from '../controllers/fallecimiento.controller';
import { simular } from '../controllers/push.controller';
import { actualizarEstadoPlan, modificarPlan, obtenerPlanes, registrarPlan } from '../controllers/plan.controller';

const router = Router();

router.get('/usuarios', obtenerUsuarios); // GET /api/admin/usuarios
router.patch('/usuarios/:id/estado', actualizarEstado); // PATCH /api/admin/usuarios/:id/estado
router.get('/auditoria', obtenerAuditoria); // GET /api/admin/auditoria
router.get('/alertas', obtenerAlertas);                     // GET /api/admin/alertas
router.post('/monitoreo/ejecutar', ejecutarMonitoreoAhora); // POST /api/admin/monitoreo/ejecutar
router.post('/usuarios/:id/simular-inactividad', simular); // demostración: envía ya la alerta (correo y push)
router.post('/usuarios/:id/adelantar-membresia', adelantarVencimientoMembresia); // solo pruebas: vencimiento del plan
router.post('/alertas/:id/adelantar', adelantarVencimiento); // POST /api/admin/alertas/:id/adelantar (solo pruebas)
router.get('/procesos-espera', obtenerProcesosEnEspera);     // GET /api/admin/procesos-espera
router.post('/procesos/:id/adelantar-espera', adelantarFinEspera); // POST /api/admin/procesos/:id/adelantar-espera (solo pruebas)
router.get('/objeciones', obtenerObjeciones);                 // GET /api/admin/objeciones
router.post('/objeciones/:id/resolver', resolverObjecion);   // desestimar o cancelar el proceso, con nota
router.get('/requisitos', obtenerCatalogo);      // GET /api/admin/requisitos
router.post('/requisitos', registrarRequisito);  // POST /api/admin/requisitos
router.put('/requisitos/:id', modificarRequisito); // PUT /api/admin/requisitos/:id
router.get('/planes', obtenerPlanes);                    // GET /api/admin/planes
router.post('/planes', registrarPlan);                   // POST /api/admin/planes
router.put('/planes/:id', modificarPlan);                // PUT /api/admin/planes/:id
router.patch('/planes/:id/estado', actualizarEstadoPlan); // PATCH /api/admin/planes/:id/estado
router.get('/pagos', obtenerPagos);                                      // GET /api/admin/pagos
router.get('/pagos/:numeroPedido/comprobante', descargarComprobanteAdmin); // GET /api/admin/pagos/:numeroPedido/comprobante
router.get('/reclamos', obtenerReclamos);                                // GET /api/admin/reclamos
router.patch('/reclamos/:id/en-proceso', marcarEnProceso);               // PATCH /api/admin/reclamos/:id/en-proceso
router.post('/reclamos/:id/respuesta', enviarRespuesta);                 // POST /api/admin/reclamos/:id/respuesta
router.get('/fallecimientos', obtenerReportes);                          // GET /api/admin/fallecimientos
router.post('/fallecimientos/:id/aprobar', aprobar);                     // abre el proceso de liberación
router.post('/fallecimientos/:id/rechazar', rechazar);                   // con el motivo

export default router;
