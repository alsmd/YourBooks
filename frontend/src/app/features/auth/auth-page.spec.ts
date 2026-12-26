import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { expect, it, vi } from 'vitest';
import { LibraryApi } from '../../core/api/library-api';
import { AuthPage } from './auth-page';

it('mostra e oculta a senha preservando o valor e retorna ao campo mascarado ao trocar de modo', () => {
  const authenticate = vi.fn();
  TestBed.configureTestingModule({
    imports: [AuthPage],
    providers: [provideRouter([]), { provide: LibraryApi, useValue: { authenticate } }],
  });
  const fixture = TestBed.createComponent(AuthPage);
  const root: HTMLElement = fixture.nativeElement;

  fixture.detectChanges();
  const password = root.querySelector<HTMLInputElement>('#auth-password')!;
  const toggle = root.querySelector<HTMLButtonElement>('.password-toggle')!;
  const email = root.querySelector<HTMLInputElement>('input[type="email"]')!;
  email.value = 'leitor@example.test';
  email.dispatchEvent(new Event('input'));
  password.value = 'senha-de-teste';
  password.dispatchEvent(new Event('input'));
  expect(password.type).toBe('password');
  expect(toggle.getAttribute('aria-label')).toBe('Mostrar senha');

  toggle.click();
  fixture.detectChanges();
  expect(password.type).toBe('text');
  expect(password.value).toBe('senha-de-teste');
  expect(toggle.getAttribute('aria-label')).toBe('Ocultar senha');

  toggle.click();
  fixture.detectChanges();
  expect(password.type).toBe('password');
  expect(password.value).toBe('senha-de-teste');

  toggle.click();
  root.querySelector<HTMLButtonElement>('.auth-switch button')!.click();
  fixture.detectChanges();
  expect(password.type).toBe('password');
  expect(password.value).toBe('');
  expect(password.getAttribute('autocomplete')).toBe('new-password');
  expect(authenticate).not.toHaveBeenCalled();
});
