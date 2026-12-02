-- 031: membresía mensual (observación de la exposición del 01/12/2026).
-- Hasta ahora un plan de pago se pagaba una vez y quedaba ACTIVA sin vencimiento (fecha_fin vacía).
-- Desde esta migración cada pago cubre un mes: fecha_fin es el día en que vence lo pagado.
--   ACTIVA y fecha_fin futura ............. vigente
--   ACTIVA y fecha_fin pasada (hasta 7 días) en gracia: conserva el plan mientras renueva
--   VENCIDA ............................... no renovó: vuelve al plan Básico (no se corta el acceso ni se borran herederos)
--   renovacion_cancelada = TRUE ........... el usuario canceló: sigue hasta fecha_fin y luego pasa a CANCELADA (sin gracia)
-- Es aditiva: se puede ejecutar más de una vez.

ALTER TABLE suscripcion ADD COLUMN IF NOT EXISTS renovacion_cancelada BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE suscripcion ADD COLUMN IF NOT EXISTS fecha_cancelacion   TIMESTAMPTZ;
-- Avisos ya enviados, para no repetirlos en cada pasada del monitoreo
ALTER TABLE suscripcion ADD COLUMN IF NOT EXISTS aviso_por_vencer TIMESTAMPTZ;
ALTER TABLE suscripcion ADD COLUMN IF NOT EXISTS aviso_vencida    TIMESTAMPTZ;

-- Los planes de pago activos que se compraron antes no tenían vencimiento: se les da un mes desde hoy
-- (no desde su compra, para que nadie pierda su plan de golpe al aplicar esta migración)
UPDATE suscripcion s SET fecha_fin = NOW() + INTERVAL '1 month'
FROM plan p
WHERE p.id_plan = s.id_plan AND s.estado = 'ACTIVA' AND s.fecha_fin IS NULL AND p.precio > 0;

CREATE INDEX IF NOT EXISTS ix_suscripcion_vence ON suscripcion (fecha_fin) WHERE estado = 'ACTIVA';
