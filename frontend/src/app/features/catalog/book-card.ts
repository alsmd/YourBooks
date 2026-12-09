import { Component, computed, input, output, signal } from '@angular/core';
import type { Book, CatalogEntry } from '../../core/api/library.models';
import { Icon } from '../../shared/ui/icon';

@Component({
  selector: 'app-book-card',
  imports: [Icon],
  templateUrl: './book-card.html',
  styleUrl: './book-card.scss',
})
export class BookCard {
  readonly book = input.required<Book>();
  readonly categories = input<readonly CatalogEntry[]>([]);
  readonly open = output<Book>();
  protected readonly failedUrl = signal<string | null>(null);
  protected readonly tone = computed(() => Array.from(this.book().title).reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 4);
  protected readonly tags = computed(() => {
    const ids = new Set(this.book().categoryIds);
    return this.categories().filter(category => ids.has(category.id)).map(category => category.name);
  });
}
