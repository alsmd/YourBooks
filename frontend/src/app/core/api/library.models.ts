export interface Credentials {
  email: string;
  password: string;
}

export interface Session {
  userId: string;
  email: string;
  token: string;
  expiresAt: string;
}

export interface BookInput {
  title: string;
  author: string | null;
  publisher: string | null;
  description: string | null;
  photoUrl: string | null;
  isbn?: string | null;
  isRead: boolean;
  categoryIds: string[];
}

export interface Book extends BookInput {
  id: string;
}

export interface RecognizedBook {
  title: string;
  author?: string | null;
  publisher?: string | null;
  description?: string | null;
  photoUrl?: string | null;
  isbn?: string | null;
  tokensUsed?: number | null;
  categories: string[];
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export type CatalogKind = 'authors' | 'publishers' | 'categories';

export interface CatalogEntry {
  id: string;
  name: string;
}

export type Catalogs = Record<CatalogKind, CatalogEntry[]>;
export type BookFilters = Record<CatalogKind, string[]>;

export const EMPTY_CATALOGS: Catalogs = { authors: [], publishers: [], categories: [] };
export const EMPTY_FILTERS: BookFilters = { authors: [], publishers: [], categories: [] };
export const MAX_NAME_LENGTH = 100;
export const MAX_BOOK_CATEGORIES = 50;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export function optionalText(value: string): string | null {
  return value.trim() || null;
}
