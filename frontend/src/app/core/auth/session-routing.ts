import { HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { SessionStore } from './session-store';

export const requireSession: CanActivateFn = () =>
  inject(SessionStore).active() ? true : inject(Router).createUrlTree(['/login']);

export const guestsOnly: CanActivateFn = () =>
  inject(SessionStore).active() ? inject(Router).createUrlTree(['/catalogo']) : true;

export const sessionInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith('/api/') || request.url.startsWith('/api/auth/')) return next(request);

  const sessions = inject(SessionStore);
  const router = inject(Router);
  const session = sessions.active();
  const authorized = session ? request.clone({ setHeaders: { Authorization: 'Bearer ' + session.token } }) : request;

  return next(authorized).pipe(catchError((error: unknown) => {
    if (error instanceof HttpErrorResponse && error.status === 401 &&
        (!sessions.user() || sessions.user()?.token === session?.token)) {
      sessions.clear();
      void router.navigate(['/login']);
    }
    return throwError(() => error);
  }));
};
