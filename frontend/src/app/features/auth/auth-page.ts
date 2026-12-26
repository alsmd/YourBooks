import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { LibraryApi } from '../../core/api/library-api';
import { requestMessage } from '../../core/api/request-state';
import { SessionStore } from '../../core/auth/session-store';
import { Brand } from '../../shared/ui/brand';
import { Icon } from '../../shared/ui/icon';

@Component({
  selector: 'app-auth-page',
  imports: [Brand, Icon, ReactiveFormsModule],
  templateUrl: './auth-page.html',
  styleUrl: './auth-page.scss',
})
export class AuthPage {
  private readonly api = inject(LibraryApi);
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  protected readonly mode = signal<'login' | 'register'>('login');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly passwordVisible = signal(false);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(128)]],
  });

  protected changeMode(): void {
    this.mode.update(mode => mode === 'login' ? 'register' : 'login');
    this.error.set('');
    this.passwordVisible.set(false);
    this.form.controls.password.reset();
  }

  protected async submit(): Promise<void> {
    if (this.busy()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { email, password } = this.form.getRawValue();
    this.error.set('');
    this.busy.set(true);
    try {
      const user = await firstValueFrom(this.api.authenticate(this.mode(), { email: email.trim(), password }));
      this.session.start(user);
      await this.router.navigate(['/catalogo']);
    } catch (error) {
      this.error.set(requestMessage(error, 'Não foi possível acessar sua conta.'));
    } finally {
      this.busy.set(false);
    }
  }
}
