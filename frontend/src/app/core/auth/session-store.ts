import { Injectable, signal } from '@angular/core';
import type { Session } from '../api/library.models';

const SESSION_KEY = 'yourbooks.session';

@Injectable({ providedIn: 'root' })
export class SessionStore {
  private readonly current = signal<Session | null>(this.restore());
  readonly user = this.current.asReadonly();

  active(): Session | null {
    const session = this.current();
    if (session && Date.parse(session.expiresAt) > Date.now()) return session;
    if (session) this.clear();
    return null;
  }

  start(session: Session): void {
    this.current.set(session);
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch {
      // A sessão permanece em memória quando o navegador bloqueia o armazenamento.
    }
  }

  clear(): void {
    this.current.set(null);
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // O navegador pode bloquear o armazenamento nesta aba.
    }
  }

  private restore(): Session | null {
    try {
      const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null') as Partial<Session> | null;
      if (saved && typeof saved.userId === 'string' && typeof saved.email === 'string' &&
          typeof saved.token === 'string' && typeof saved.expiresAt === 'string' &&
          Date.parse(saved.expiresAt) > Date.now()) return saved as Session;
    } catch {
      // Um valor inválido ou armazenamento indisponível exige novo login.
    }
    return null;
  }
}
