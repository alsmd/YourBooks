import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, type Observable } from 'rxjs';
import { LibraryApi } from '../api/library-api';
import type { CatalogEntry, CatalogKind } from '../api/library.models';
import { matchCatalogName } from './catalog-match';

type CatalogRequest = <T>(request: Observable<T>) => Promise<T>;

@Injectable({ providedIn: 'root' })
export class CatalogResolver {
  private readonly api = inject(LibraryApi);

  async suggest(kind: CatalogKind, value: string, entries: readonly CatalogEntry[]): Promise<CatalogEntry | undefined> {
    if (!value.trim()) return undefined;
    const results = await firstValueFrom(this.api.catalog(kind, value));
    return matchCatalogName(value, [...new Map([...entries, ...results].map(entry => [entry.id, entry])).values()], true);
  }

  async ensure(kind: CatalogKind, value: string, entries: readonly CatalogEntry[], request: CatalogRequest = firstValueFrom): Promise<CatalogEntry> {
    const name = value.trim();
    const existing = matchCatalogName(name, entries) ?? await this.lookup(kind, name, request);
    if (existing) return existing;

    try {
      return await request(this.api.saveCatalogEntry(kind, name));
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 409) {
        const concurrentEntry = await this.lookup(kind, name, request) ??
          matchCatalogName(name, await request(this.api.catalog(kind)));
        if (concurrentEntry) return concurrentEntry;
      }
      throw error;
    }
  }

  private async lookup(kind: CatalogKind, name: string, request: CatalogRequest): Promise<CatalogEntry | undefined> {
    return matchCatalogName(name, await request(this.api.catalog(kind, name)));
  }
}
