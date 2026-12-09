import { Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { debounceTime, firstValueFrom, map, switchMap } from 'rxjs';
import { LibraryApi } from '../../core/api/library-api';
import { MAX_NAME_LENGTH, type CatalogEntry, type CatalogKind } from '../../core/api/library.models';
import { load, requestMessage, type RequestState } from '../../core/api/request-state';
import { SessionStore } from '../../core/auth/session-store';
import { Feedback } from '../../shared/ui/feedback';
import { Icon } from '../../shared/ui/icon';

const GROUPS = [
  { kind: 'categories', label: 'Categorias', singular: 'categoria' },
  { kind: 'authors', label: 'Autores', singular: 'autor' },
  { kind: 'publishers', label: 'Editoras', singular: 'editora' },
] as const;

@Component({
  selector: 'app-settings-page',
  imports: [ReactiveFormsModule, Feedback, Icon],
  templateUrl: './settings-page.html',
  styleUrl: './settings-page.scss',
})
export class SettingsPage {
  private readonly api = inject(LibraryApi);
  private readonly router = inject(Router);
  protected readonly session = inject(SessionStore);
  protected readonly groups = GROUPS;
  protected readonly kind = signal<CatalogKind>('categories');
  protected readonly group = computed(() => GROUPS.find(group => group.kind === this.kind())!);
  protected readonly search = signal('');
  private readonly refresh = signal(0);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly pendingDelete = signal<CatalogEntry | null>(null);
  protected readonly editor = signal<{ id?: string } | null>(null);
  protected readonly name = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(MAX_NAME_LENGTH)] });
  private readonly query = computed(() => ({
    kind: this.kind(), name: this.search().trim(), refresh: this.refresh(),
  }));

  private readonly response = toSignal(toObservable(this.query).pipe(
    debounceTime(120),
    switchMap(query => load(this.api.catalog(query.kind, query.name), 'Não foi possível carregar os cadastros.')
      .pipe(map(state => ({ query, state })))),
  ));

  protected readonly view = computed<RequestState<CatalogEntry[]>>(() => {
    const response = this.response();
    return response?.query === this.query() ? response!.state : { status: 'loading' };
  });

  protected select(kind: CatalogKind): void {
    if (kind === this.kind()) return;
    this.closeEditor();
    this.kind.set(kind);
    this.search.set('');
    this.error.set('');
    this.pendingDelete.set(null);
  }

  protected openEditor(entry?: CatalogEntry): void {
    this.closeEditor();
    this.pendingDelete.set(null);
    this.name.reset(entry?.name ?? '');
    this.editor.set({ id: entry?.id });
  }

  protected closeEditor(): void {
    this.editor.set(null);
    this.error.set('');
  }

  protected confirmDelete(entry: CatalogEntry): void {
    this.closeEditor();
    this.pendingDelete.set(entry);
  }

  protected reload(): void {
    this.refresh.update(counter => counter + 1);
  }

  protected async save(): Promise<void> {
    const editor = this.editor();
    if (!editor || this.busy()) return;
    const value = this.name.value.trim();
    if (!value || this.name.invalid) {
      this.error.set('Informe um nome de até 100 caracteres.');
      return;
    }

    this.error.set('');
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.saveCatalogEntry(this.kind(), value, editor.id));
      this.closeEditor();
      this.search.set('');
      this.reload();
    } catch (error) {
      this.error.set(requestMessage(error, 'Não foi possível salvar o cadastro.'));
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove(): Promise<void> {
    const entry = this.pendingDelete();
    if (!entry || this.busy()) return;
    this.error.set('');
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.deleteCatalogEntry(this.kind(), entry.id));
      this.pendingDelete.set(null);
      this.reload();
    } catch (error) {
      this.error.set(requestMessage(error, 'Não foi possível excluir o cadastro.'));
    } finally {
      this.busy.set(false);
    }
  }

  protected signOut(): void {
    this.session.clear();
    void this.router.navigate(['/login']);
  }
}
