export const ISBN_SCAN_GAP_MS = 150;
const MAX_AVERAGE_KEY_INTERVAL_MS = 65;
export const MAX_ISBN_INPUT_LENGTH = 32;

export function normalizeIsbn(input: string): string | null {
  if (input.length > MAX_ISBN_INPUT_LENGTH) return null;
  const isbn = input.replace(/[\s-]/g, '').toUpperCase();

  if (/^\d{9}[\dX]$/.test(isbn)) {
    const total = [...isbn].reduce((sum, char, index) => sum + (char === 'X' ? 10 : Number(char)) * (10 - index), 0);
    return total % 11 === 0 ? isbn : null;
  }

  if (/^97[89]\d{10}$/.test(isbn)) {
    const total = [...isbn].reduce((sum, char, index) => sum + Number(char) * (index % 2 === 0 ? 1 : 3), 0);
    return total % 10 === 0 ? isbn : null;
  }

  return null;
}

export class IsbnKeyboardReader {
  private buffer = '';
  private firstKeyTime = 0;
  private lastKeyTime = 0;

  push(key: string, time: number): boolean {
    if (!/^[\dXx -]$/.test(key)) {
      this.reset();
      return false;
    }

    if (!this.buffer || time - this.lastKeyTime > ISBN_SCAN_GAP_MS) {
      this.reset();
      this.firstKeyTime = time;
    }

    if (this.buffer.length <= MAX_ISBN_INPUT_LENGTH) this.buffer += key;
    this.lastKeyTime = time;
    return true;
  }

  take(): string | null {
    const average = (this.lastKeyTime - this.firstKeyTime) / (this.buffer.length - 1);
    const isbn = average <= MAX_AVERAGE_KEY_INTERVAL_MS ? normalizeIsbn(this.buffer) : null;
    this.reset();
    return isbn;
  }

  reset(): void {
    this.buffer = '';
    this.firstKeyTime = 0;
    this.lastKeyTime = 0;
  }
}
