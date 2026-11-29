-- 030: notificaciones push de la app instalable (mejora M9).
-- Cada fila es un dispositivo (navegador o celular) que aceptó recibir avisos. Es del propietario (id_usuario)
-- o de un heredero (correo_heredero: el heredero entra al portal con su correo, no tiene cuenta de usuario).
-- endpoint, p256dh y auth los entrega el navegador; sin ellos no se puede enviar nada a ese dispositivo.
-- Es aditiva: se puede ejecutar más de una vez.

CREATE TABLE IF NOT EXISTS suscripcion_push (
    id_suscripcion_push INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_usuario          INT,
    correo_heredero     VARCHAR(150),
    endpoint            TEXT        NOT NULL UNIQUE,
    p256dh              VARCHAR(200) NOT NULL,
    auth                VARCHAR(100) NOT NULL,
    fecha_registro      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_push_usuario FOREIGN KEY (id_usuario) REFERENCES usuario(id_usuario),
    CONSTRAINT ck_push_dueno CHECK (id_usuario IS NOT NULL OR correo_heredero IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS ix_push_usuario ON suscripcion_push (id_usuario);
CREATE INDEX IF NOT EXISTS ix_push_heredero ON suscripcion_push (LOWER(correo_heredero));

ALTER TABLE suscripcion_push ENABLE ROW LEVEL SECURITY;
