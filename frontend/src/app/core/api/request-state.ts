import { HttpErrorResponse } from '@angular/common/http';
import { catchError, map, type Observable, of, startWith } from 'rxjs';

export type RequestState<T> =
  | { status: 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'error'; message: string };

export function requestMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0 || error.status === 502 && typeof error.error !== 'object') {
      return 'A conexão com a API está indisponível. Tente novamente.';
    }
    const problem = error.error as { detail?: unknown; errors?: Record<string, string[]> } | null;
    if (typeof problem?.detail === 'string') return problem.detail;
    if (problem?.errors && typeof problem.errors === 'object') {
      return Object.values(problem.errors).flat().filter(message => typeof message === 'string').join(' ') || fallback;
    }
  }
  return error instanceof Error && !(error instanceof HttpErrorResponse) ? error.message : fallback;
}

export function load<T>(source: Observable<T>, fallback: string): Observable<RequestState<T>> {
  return source.pipe(
    map((data): RequestState<T> => ({ status: 'ready', data })),
    catchError((error: unknown) => of<RequestState<T>>({ status: 'error', message: requestMessage(error, fallback) })),
    startWith<RequestState<T>>({ status: 'loading' }),
  );
}
