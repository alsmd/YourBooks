import { describe, expect, it } from 'vitest';
import { ISBN_SCAN_GAP_MS, IsbnKeyboardReader, normalizeIsbn } from './isbn-reader';

describe('Leitor de ISBN compartilhado', () => {
  it('valida ISBN-10 e ISBN-13 pelo dígito verificador', () => {
    expect(normalizeIsbn(' 978-0-385-47257-9 ')).toBe('9780385472579');
    expect(normalizeIsbn('0-8044-2957-x')).toBe('080442957X');
    expect(normalizeIsbn('9780385472578')).toBeNull();
    expect(normalizeIsbn('5901234123457')).toBeNull();
  });

  it('consome apenas uma vez a sequência rápida do scanner', () => {
    const reader = new IsbnKeyboardReader();
    [...'9780385472579'].forEach((key, index) => reader.push(key, index * 12));
    expect(reader.take()).toBe('9780385472579');
    expect(reader.take()).toBeNull();
  });

  it('descarta sequências lentas e interrompidas', () => {
    const reader = new IsbnKeyboardReader();
    [...'9780385472579'].forEach((key, index) => reader.push(key, index * 100));
    expect(reader.take()).toBeNull();

    reader.push('5', 0);
    [...'080442957X'].forEach((key, index) => reader.push(key, ISBN_SCAN_GAP_MS + 1 + index * 12));
    expect(reader.take()).toBe('080442957X');
  });
});
