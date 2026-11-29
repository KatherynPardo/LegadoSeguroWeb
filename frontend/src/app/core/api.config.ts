// Dirección base de la API (backend Express).
// En la computadora (localhost) se llama directo al backend en el puerto 5000.
// Publicado en Vercel se usa "/api": Vercel reenvía esos pedidos al backend (ver frontend/vercel.json),
// así el navegador habla con un solo dominio y no hay problemas de CORS.
const enLocal = ['localhost', '127.0.0.1'].includes(location.hostname);

export const API_URL = enLocal ? 'http://localhost:5000/api' : '/api';
