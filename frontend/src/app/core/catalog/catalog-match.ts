import type { CatalogEntry } from '../api/library.models';

export function catalogKey(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');
}

function compact(value: string): string {
  return catalogKey(value).normalize('NFKD').replace(/[^\p{L}\p{Nd}]/gu, '');
}

export function catalogIdentity(value: string): string {
  return compact(value) || catalogKey(value);
}

export function matchCatalogName(name: string, entries: readonly CatalogEntry[], allowPartial = false): CatalogEntry | undefined {
  const key = catalogKey(name);
  if (!key) return undefined;

  const exact = entries.find(entry => catalogKey(entry.name) === key);
  if (exact) return exact;

  const normalized = compact(name);
  if (!normalized) return undefined;

  const equivalent = entries.filter(entry => compact(entry.name) === normalized);
  if (equivalent.length === 1) return equivalent[0];
  if (equivalent.length > 1 || !allowPartial || normalized.length < 4) return undefined;

  const candidates = entries.filter(entry => compact(entry.name).includes(normalized));
  return candidates.length === 1 ? candidates[0] : undefined;
}
