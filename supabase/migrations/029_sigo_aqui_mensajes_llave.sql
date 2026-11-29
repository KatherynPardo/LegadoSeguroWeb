-- 029: mejoras M10, M8 y M7 de la propuesta de mejoras.
-- Es aditiva: se puede ejecutar más de una vez.

-- M10 · "Sigo aquí" con un clic: el correo de alerta trae un enlace de un solo uso.
-- Se guarda solo la huella SHA-256 del enlace (como los códigos de verificación), nunca el enlace.
ALTER TABLE alerta_inactividad
  ADD COLUMN IF NOT EXISTS token_hash  VARCHAR(64),
  ADD COLUMN IF NOT EXISTS fecha_token TIMESTAMPTZ;   -- cuándo se usó el enlace (NULL = sin usar)

-- M8 · Mensaje póstumo: carta o audio del propietario, cifrado con AES-256-GCM en el servidor.
-- id_beneficiario NULL = para todos sus herederos. Se entrega cuando el proceso queda LIBERADO.
CREATE TABLE IF NOT EXISTS mensaje_postumo (
    id_mensaje        INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_usuario        INT          NOT NULL,
    id_beneficiario   INT,
    tipo              VARCHAR(10)  NOT NULL,          -- 'TEXTO' | 'AUDIO'
    titulo            VARCHAR(100) NOT NULL,
    contenido_cifrado TEXT         NOT NULL,          -- la carta o el audio (data URL), cifrados
    fecha_registro    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_mensaje_usuario     FOREIGN KEY (id_usuario)      REFERENCES usuario(id_usuario),
    CONSTRAINT fk_mensaje_beneficiario FOREIGN KEY (id_beneficiario) REFERENCES beneficiario(id_beneficiario),
    CONSTRAINT ck_mensaje_tipo CHECK (tipo IN ('TEXTO', 'AUDIO'))
);

-- M7 · Llave compartida: el secreto se cifra EN EL NAVEGADOR del propietario (Web Crypto, AES-GCM) y la llave
-- se reparte con el esquema de Shamir. El servidor guarda solo el texto cifrado y la huella de cada parte:
-- nunca la llave ni las partes, así que ni el sistema ni un atacante con la base pueden descifrarlo.
CREATE TABLE IF NOT EXISTS caja_cifrada (
    id_caja         INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_usuario      INT          NOT NULL,
    titulo          VARCHAR(100) NOT NULL,
    contenido       TEXT         NOT NULL,            -- texto cifrado con AES-GCM (base64)
    iv              VARCHAR(32)  NOT NULL,            -- vector de inicio (base64)
    minimo_partes   INT          NOT NULL,            -- k: partes necesarias para abrirla
    total_partes    INT          NOT NULL,            -- N: partes repartidas
    fecha_registro  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_caja_usuario FOREIGN KEY (id_usuario) REFERENCES usuario(id_usuario),
    CONSTRAINT ck_caja_partes CHECK (minimo_partes >= 2 AND minimo_partes <= total_partes AND total_partes <= 10)
);

CREATE TABLE IF NOT EXISTS parte_llave (
    id_caja         INT         NOT NULL,
    id_beneficiario INT         NOT NULL,
    huella          VARCHAR(64) NOT NULL,             -- SHA-256 de la parte: permite decir "parte válida" sin guardarla
    PRIMARY KEY (id_caja, id_beneficiario),
    CONSTRAINT fk_parte_caja        FOREIGN KEY (id_caja)         REFERENCES caja_cifrada(id_caja),
    CONSTRAINT fk_parte_beneficiario FOREIGN KEY (id_beneficiario) REFERENCES beneficiario(id_beneficiario)
);

ALTER TABLE mensaje_postumo ENABLE ROW LEVEL SECURITY;
ALTER TABLE caja_cifrada    ENABLE ROW LEVEL SECURITY;
ALTER TABLE parte_llave     ENABLE ROW LEVEL SECURITY;
