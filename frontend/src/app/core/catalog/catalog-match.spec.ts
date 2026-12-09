import { describe, expect, it } from 'vitest';
import { matchCatalogName } from './catalog-match';

describe('Correspondência de cadastros da digitalização', () => {
  const entries = [
    { id: 'writer-1', name: 'J. R. R. Tolkien' },
    { id: 'writer-2', name: 'Clarice Lispector' },
    { id: 'category-1', name: 'Ficção científica' },
  ];

  it('reutiliza o cadastro com variações de espaços, pontuação e acentos', () => {
    expect(matchCatalogName('  j.r.r. tolkien ', entries)?.id).toBe('writer-1');
    expect(matchCatalogName(' J R R Tolkien ', entries)?.id).toBe('writer-1');
    expect(matchCatalogName('JRR Tolkien', entries)?.id).toBe('writer-1');
    expect(matchCatalogName('ficcao cientifica', entries)?.id).toBe('category-1');
  });

  it('seleciona a correspondência parcial quando ela é única', () => {
    expect(matchCatalogName('Tolkien', entries, true)?.name).toBe('J. R. R. Tolkien');
    expect(matchCatalogName('Tolkien', entries)).toBeUndefined();
  });

  it('deixa correspondências ambíguas para revisão', () => {
    const authors = [...entries, { id: 'writer-3', name: 'Christopher Tolkien' }];
    expect(matchCatalogName('Tolkien', authors, true)).toBeUndefined();
    expect(matchCatalogName('Christopher Tolkien', authors, true)?.id).toBe('writer-3');
  });
});
