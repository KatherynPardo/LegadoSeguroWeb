import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { PortalService } from '../services/portal.service';
import { ValidadorService } from '../services/validador.service';
import { API_URL } from './api.config';

// Interceptor: agrega el token a cada pedido y, si el backend responde 401, cierra la sesión.
// Los pedidos al portal usan la sesión del heredero; los del validador, la suya; todos los demás, la del propietario.
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const portal = inject(PortalService);
  const validador = inject(ValidadorService);

  const esPortal = req.url.includes('/portal/');
  const esValidador = req.url.startsWith(API_URL + '/validador/'); // no confundir con /reglas/validador del propietario
  const token = esPortal ? portal.getToken() : esValidador ? validador.getToken() : auth.getToken();

  const pedido = token
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(pedido).pipe(
    catchError(error => {
      // En el login un 401 solo significa "contraseña incorrecta": no se cierra nada
      if (error.status === 401 && !req.url.includes('/auth/login')) {
        if (esPortal) portal.salir();
        else if (esValidador) validador.salir();
        else auth.logout();
      }
      return throwError(() => error);
    })
  );
};
