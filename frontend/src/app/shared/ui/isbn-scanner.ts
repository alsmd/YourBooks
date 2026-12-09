import { Directive, input, OnDestroy, output } from '@angular/core';
import { ISBN_SCAN_GAP_MS, IsbnKeyboardReader } from './isbn-reader';

@Directive({
  selector: '[appIsbnScanner]',
  host: { '(document:keydown)': 'read($event)' },
})
export class IsbnScanner implements OnDestroy {
  readonly active = input(true, { alias: 'appIsbnScanner' });
  readonly textFields = input(false, { alias: 'isbnScannerTextFields' });
  readonly scanned = output<string>();

  private readonly reader = new IsbnKeyboardReader();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private originalInput: { element: HTMLInputElement; value: string; start: number | null; end: number | null } | undefined;

  protected read(event: KeyboardEvent): void {
    const target = event.target;
    const textField = target instanceof HTMLInputElement && ['text', 'search'].includes(target.type) &&
      (this.textFields() || target.hasAttribute('data-isbn-scanner-input')) ? target : null;
    const editable = target instanceof Element && target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])');
    if (!this.active() || (editable && !textField) || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) {
      this.reset();
      return;
    }
    if (event.repeat || event.key === 'Shift') return;

    if (event.key === 'Enter' || event.key === 'Tab') {
      if (this.finish()) event.preventDefault();
      return;
    }
    if (!this.reader.push(event.key, event.timeStamp)) {
      this.reset();
      return;
    }

    if (textField && (!this.timer || this.originalInput?.element !== textField)) {
      this.originalInput = { element: textField, value: textField.value,
        start: textField.selectionStart, end: textField.selectionEnd };
    }

    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.finish(), ISBN_SCAN_GAP_MS);
  }

  private finish(): boolean {
    const isbn = this.reader.take();
    const original = this.originalInput;
    this.reset();
    if (!isbn || !this.active()) return false;

    if (original && original.element.value !== original.value) {
      original.element.value = original.value;
      original.element.setSelectionRange(original.start, original.end);
      original.element.dispatchEvent(new Event('input', { bubbles: true }));
    }
    this.scanned.emit(isbn);
    return true;
  }

  private reset(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.originalInput = undefined;
    this.reader.reset();
  }

  ngOnDestroy(): void { this.reset(); }
}
