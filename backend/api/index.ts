// Punto de entrada en Vercel: la aplicación Express corre como función serverless.
// En local se sigue usando src/server.ts (npm run dev), que además programa el monitoreo cada hora;
// en Vercel el monitoreo lo dispara un cron diario (vercel.json) y el botón del administrador.
import app from '../src/app';

export default app;
