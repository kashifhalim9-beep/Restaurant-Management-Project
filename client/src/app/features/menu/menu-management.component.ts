import { CurrencyPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MenuCategory, MenuItem } from '../../core/models';
import { MenuService } from '../../core/services/menu.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { menuPhoto } from '../../core/services/menu-photo';

@Component({
  selector: 'app-menu-management',
  standalone: true,
  imports: [CurrencyPipe, FormsModule],
  templateUrl: './menu-management.component.html',
  styleUrl: './menu-management.component.css',
})
export class MenuManagementComponent implements OnInit {
  readonly menu = inject(MenuService);
  readonly menuImageFor = menuPhoto;
  readonly search = signal('');
  readonly editor = signal<'item' | 'category' | null>(null);
  readonly editingItem = signal<MenuItem | null>(null);
  readonly editingCategory = signal<MenuCategory | null>(null);
  readonly toast = signal('');
  readonly error = signal('');
  itemForm = this.emptyItem();
  categoryForm = { name: '', description: '' };

  get filteredItems(): MenuItem[] {
    const term = this.search().trim().toLowerCase();
    return this.menu.items().filter((item) => !term || `${item.name} ${item.description}`.toLowerCase().includes(term));
  }

  ngOnInit(): void {
    this.menu.load().subscribe({ error: (error: unknown) => this.report(error) });
  }

  openItem(item?: MenuItem): void {
    this.editingItem.set(item ?? null);
    this.itemForm = item ? {
      name: item.name, description: item.description, categoryId: item.categoryId, price: item.price,
      taxRate: item.taxRate, available: item.available, allergens: item.allergens.join(', '),
    } : this.emptyItem();
    this.editor.set('item');
  }

  openCategory(category?: MenuCategory): void {
    this.editingCategory.set(category ?? null);
    this.categoryForm = category ? { name: category.name, description: category.description ?? '' } : { name: '', description: '' };
    this.editor.set('category');
  }

  saveItem(): void {
    const allergens = this.itemForm.allergens.split(',').map((value) => value.trim()).filter(Boolean);
    const { allergens: _allergens, ...fields } = this.itemForm;
    const request = this.editingItem()
      ? this.menu.update(this.editingItem()!.id, { ...fields, allergens })
      : this.menu.create({ ...fields, allergens });
    request.subscribe({
      next: () => { this.editor.set(null); this.notify('Menu item saved'); },
      error: (error: unknown) => this.report(error),
    });
  }

  saveCategory(): void {
    const category = this.editingCategory();
    const request = category
      ? this.menu.updateCategory(category.id, this.categoryForm)
      : this.menu.createCategory(this.categoryForm);
    request.subscribe({
      next: () => { this.editor.set(null); this.notify('Category saved'); },
      error: (error: unknown) => this.report(error),
    });
  }

  removeItem(item: MenuItem): void {
    if (!window.confirm(`Delete "${item.name}" from the menu?`)) return;
    this.menu.delete(item.id).subscribe({
      next: () => this.notify('Menu item deleted'),
      error: (error: unknown) => this.report(error),
    });
  }

  removeCategory(category: MenuCategory): void {
    if (!window.confirm(`Delete the "${category.name}" category?`)) return;
    this.menu.deleteCategory(category.id).subscribe({
      next: () => this.notify('Category deleted'),
      error: (error: unknown) => this.report(error),
    });
  }

  toggleAvailability(item: MenuItem): void {
    this.menu.update(item.id, { available: !item.available }).subscribe({
      error: (error: unknown) => this.report(error),
    });
  }

  categoryName(id: string): string {
    return this.menu.categories().find((category) => category.id === id)?.name ?? 'Uncategorized';
  }

  private emptyItem() {
    return { name: '', description: '', categoryId: '', price: 0, taxRate: 0.05, available: true, allergens: '' };
  }

  report(error: unknown): void {
    this.error.set(apiErrorMessage(error));
  }

  private notify(message: string): void {
    this.toast.set(message);
    window.setTimeout(() => this.toast.set(''), 3000);
  }
}
