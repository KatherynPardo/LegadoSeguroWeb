-- 028: Reporte de fallecimiento por el heredero y revisión del administrador.
-- La tabla reporte_fallecimiento ya existía (001) sin uso. Se agregan la fecha de fallecimiento declarada
-- y la observación del administrador (motivo del rechazo o nota de la aprobación).
-- documentacion_adjunta guarda el número del acta o certificado de defunción que declara el heredero.
-- Estados: PENDIENTE -> APROBADO (abre el proceso de liberación) | RECHAZADO.
-- Es aditiva: se puede ejecutar más de una vez.

ALTER TABLE reporte_fallecimiento
  ADD COLUMN IF NOT EXISTS fecha_fallecimiento DATE,
  ADD COLUMN IF NOT EXISTS observacion         VARCHAR(300);

-- Un heredero no puede tener dos reportes pendientes a la vez
CREATE UNIQUE INDEX IF NOT EXISTS uq_reporte_pendiente
  ON reporte_fallecimiento (id_beneficiario_reportante) WHERE estado = 'PENDIENTE';

-- Solo el backend (rol de servicio) usa estas tablas
ALTER TABLE reporte_fallecimiento ENABLE ROW LEVEL SECURITY;
ALTER TABLE validador_externo     ENABLE ROW LEVEL SECURITY;
ALTER TABLE validacion_externa    ENABLE ROW LEVEL SECURITY;
