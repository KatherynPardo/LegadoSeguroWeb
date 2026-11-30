// database.ts
// Conexión a la base de datos de Supabase (que por dentro es PostgreSQL).
// La dirección de conexión NO se escribe aquí: viene del .env a través de env.ts,
// para que la contraseña nunca quede dentro del código ni se suba a GitHub.

import { Pool } from 'pg';
import { DATABASE_URL, DB_POOL_MAX } from './env';

// En Vercel cada instancia de la función abre sus propias conexiones, y una instancia congelada
// no las suelta. En el modo sesión del pooler de Supabase (puerto 5432) eso agota el límite de
// 15 clientes y la API deja de responder. Por eso, en Vercel se usa siempre el modo transacción
// (puerto 6543), que comparte las conexiones reales entre todos los clientes.
function direccionDeConexion(): string | undefined {
  if (!DATABASE_URL || !process.env.VERCEL) return DATABASE_URL;
  try {
    const url = new URL(DATABASE_URL);
    if (url.hostname.endsWith('pooler.supabase.com') && url.port === '5432') {
      url.port = '6543';
      return url.toString();
    }
  } catch {
    // Si la dirección no se puede leer, se usa tal cual
  }
  return DATABASE_URL;
}

// Un "pool" es un grupo de conexiones abiertas que se reutilizan,
// en vez de abrir y cerrar una conexión nueva en cada consulta.
export const pool = new Pool({
  connectionString: direccionDeConexion(),
  max: DB_POOL_MAX, // en Vercel se baja con DB_POOL_MAX (cada instancia abre las suyas)
  idleTimeoutMillis: 10000, // una conexión sin uso se cierra a los 10 segundos
  connectionTimeoutMillis: 10000, // si la base no responde, se avisa en vez de esperar sin fin
  ssl: { rejectUnauthorized: false } // Supabase exige conexión cifrada (SSL)
});
