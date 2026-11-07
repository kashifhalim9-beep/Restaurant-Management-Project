import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, forkJoin, map, Observable, of, tap, throwError } from 'rxjs';
import { ApiResponse, MenuCategory, MenuItem } from '../models';
import { API_URL } from './api.constants';

const sampleCategories: MenuCategory[] = [
  { id: 'starters', name: 'Starters' },
  { id: 'mains', name: 'Main Course' },
  { id: 'desserts', name: 'Desserts' },
  { id: 'drinks', name: 'Beverages' },
];

const sampleItems: MenuItem[] = [
  { id: 'item-1', name: 'Paneer Tikka', description: 'Tandoor-grilled paneer with peppers and mint chutney', categoryId: 'starters', price: 280, taxRate: 0.05, available: true, allergens: ['Dairy'] },
  { id: 'item-2', name: 'Chicken Tikka', description: 'Yogurt-marinated chicken grilled in the tandoor', categoryId: 'starters', price: 320, taxRate: 0.05, available: true, allergens: ['Dairy'] },
  { id: 'item-3', name: 'Veg Manchurian', description: 'Crispy vegetable dumplings tossed in Indo-Chinese sauce', categoryId: 'starters', price: 220, taxRate: 0.05, available: true, allergens: ['Soy', 'Gluten'] },
  { id: 'item-4', name: 'Hara Bhara Kebab', description: 'Spinach, peas and potato kebabs with mint chutney', categoryId: 'starters', price: 240, taxRate: 0.05, available: true, allergens: ['Gluten'] },
  { id: 'item-5', name: 'Butter Chicken', description: 'Tandoori chicken in a creamy tomato and butter gravy', categoryId: 'mains', price: 420, taxRate: 0.05, available: true, allergens: ['Dairy'] },
  { id: 'item-6', name: 'Paneer Butter Masala', description: 'Paneer simmered in a rich tomato, butter and cream gravy', categoryId: 'mains', price: 340, taxRate: 0.05, available: true, allergens: ['Dairy'] },
  { id: 'item-7', name: 'Dal Makhani', description: 'Slow-cooked black lentils finished with butter and cream', categoryId: 'mains', price: 290, taxRate: 0.05, available: true, allergens: ['Dairy'] },
  { id: 'item-8', name: 'Chicken Biryani', description: 'Fragrant basmati rice layered with spiced chicken', categoryId: 'mains', price: 360, taxRate: 0.05, available: true, allergens: ['Dairy'] },
  { id: 'item-9', name: 'Veg Biryani', description: 'Basmati rice cooked with seasonal vegetables and spices', categoryId: 'mains', price: 280, taxRate: 0.05, available: true, allergens: ['Dairy'] },
  { id: 'item-10', name: 'Kadai Paneer', description: 'Paneer, peppers and crushed spices in kadai masala', categoryId: 'mains', price: 330, taxRate: 0.05, available: true, allergens: ['Dairy'] },
  { id: 'item-11', name: 'Roti', description: 'Whole-wheat tandoor-baked flatbread', categoryId: 'mains', price: 35, taxRate: 0.05, available: true, allergens: ['Gluten'] },
  { id: 'item-12', name: 'Butter Naan', description: 'Soft leavened tandoor bread brushed with butter', categoryId: 'mains', price: 55, taxRate: 0.05, available: true, allergens: ['Gluten', 'Dairy'] },
  { id: 'item-13', name: 'Gulab Jamun', description: 'Milk dumplings soaked in cardamom sugar syrup', categoryId: 'desserts', price: 120, taxRate: 0.05, available: true, allergens: ['Dairy', 'Gluten'] },
  { id: 'item-14', name: 'Rasmalai', description: 'Soft paneer patties served in saffron milk', categoryId: 'desserts', price: 150, taxRate: 0.05, available: true, allergens: ['Dairy', 'Nuts'] },
  { id: 'item-15', name: 'Kheer', description: 'Traditional rice pudding with cardamom and nuts', categoryId: 'desserts', price: 130, taxRate: 0.05, available: true, allergens: ['Dairy', 'Nuts'] },
  { id: 'item-16', name: 'Gajar Ka Halwa', description: 'Warm carrot pudding finished with nuts and ghee', categoryId: 'desserts', price: 140, taxRate: 0.05, available: true, allergens: ['Dairy', 'Nuts'] },
  { id: 'item-17', name: 'Masala Chai', description: 'Indian tea simmered with milk and warming spices', categoryId: 'drinks', price: 60, taxRate: 0.05, available: true, allergens: ['Dairy'] },
  { id: 'item-18', name: 'Mango Lassi', description: 'Yogurt drink blended with ripe mango', categoryId: 'drinks', price: 130, taxRate: 0.05, available: true, allergens: ['Dairy'] },
  { id: 'item-19', name: 'Sweet Lassi', description: 'Chilled yogurt drink lightly sweetened', categoryId: 'drinks', price: 110, taxRate: 0.05, available: true, allergens: ['Dairy'] },
  { id: 'item-20', name: 'Fresh Lime Soda', description: 'Fresh lime with soda, served sweet or salted', categoryId: 'drinks', price: 90, taxRate: 0.05, available: true, allergens: [] },
  { id: 'item-21', name: 'Cold Coffee', description: 'Chilled blended coffee topped with a light froth', categoryId: 'drinks', price: 150, taxRate: 0.18, available: true, allergens: ['Dairy'] },
];

@Injectable({ providedIn: 'root' })
export class MenuService {
  private readonly http = inject(HttpClient);
  private readonly itemState = signal<MenuItem[]>([]);
  private readonly categoryState = signal<MenuCategory[]>([]);
  private offlineItems = [...sampleItems];
  private offlineCategories = [...sampleCategories];

  readonly items = this.itemState.asReadonly();
  readonly categories = this.categoryState.asReadonly();
  readonly availableItems = computed(() => this.itemState().filter((item) => item.available));

  load(): Observable<void> {
    return forkJoin({
      items: this.http.get<ApiResponse<MenuItem[]>>(`${API_URL}/menu-items`).pipe(
        map(({ data }) => data),
        catchError((error: HttpErrorResponse) => this.fallback(error, this.offlineItems)),
      ),
      categories: this.http.get<ApiResponse<MenuCategory[]>>(`${API_URL}/categories`).pipe(
        map(({ data }) => data),
        catchError((error: HttpErrorResponse) => this.fallback(error, this.offlineCategories)),
      ),
    }).pipe(
      tap(({ items, categories }) => {
        this.itemState.set(items);
        this.categoryState.set(categories);
      }),
      map(() => undefined),
    );
  }

  create(item: Omit<MenuItem, 'id'>): Observable<MenuItem> {
    return this.http.post<ApiResponse<MenuItem>>(`${API_URL}/menu-items`, item).pipe(
      map(({ data }) => data),
      catchError((error: HttpErrorResponse) => {
        if (error.status !== 0) return throwError(() => error);
        const created: MenuItem = { ...item, id: `offline-${Date.now()}` };
        this.offlineItems = [...this.offlineItems, created];
        return of(created);
      }),
      tap((created) => this.itemState.update((items) => [...items, created])),
    );
  }

  update(id: string, changes: Partial<MenuItem>): Observable<MenuItem> {
    return this.http.put<ApiResponse<MenuItem>>(`${API_URL}/menu-items/${encodeURIComponent(id)}`, changes).pipe(
      map(({ data }) => data),
      catchError((error: HttpErrorResponse) => {
        if (error.status !== 0) return throwError(() => error);
        const current = this.offlineItems.find((item) => item.id === id);
        if (!current) return throwError(() => new Error(`Menu item ${id} was not found.`));
        const updated = { ...current, ...changes };
        this.offlineItems = this.offlineItems.map((item) => item.id === id ? updated : item);
        return of(updated);
      }),
      tap((updated) => this.itemState.update((items) => items.map((item) => item.id === id ? updated : item))),
    );
  }

  delete(id: string): Observable<void> {
    return this.http.delete<ApiResponse<null>>(`${API_URL}/menu-items/${encodeURIComponent(id)}`).pipe(
      catchError((error: HttpErrorResponse) => {
        if (error.status !== 0) return throwError(() => error);
        this.offlineItems = this.offlineItems.filter((item) => item.id !== id);
        return of({ data: null });
      }),
      tap(() => this.itemState.update((items) => items.filter((item) => item.id !== id))),
      map(() => undefined),
    );
  }

  createCategory(category: Omit<MenuCategory, 'id'>): Observable<MenuCategory> {
    return this.http.post<ApiResponse<MenuCategory>>(`${API_URL}/categories`, category).pipe(
      map(({ data }) => data),
      catchError((error: HttpErrorResponse) => {
        if (error.status !== 0) return throwError(() => error);
        const created = { ...category, id: `offline-${Date.now()}` };
        this.offlineCategories = [...this.offlineCategories, created];
        return of(created);
      }),
      tap((created) => this.categoryState.update((categories) => [...categories, created])),
    );
  }

  updateCategory(id: string, changes: Partial<MenuCategory>): Observable<MenuCategory> {
    return this.http.put<ApiResponse<MenuCategory>>(`${API_URL}/categories/${encodeURIComponent(id)}`, changes).pipe(
      map(({ data }) => data),
      catchError((error: HttpErrorResponse) => {
        if (error.status !== 0) return throwError(() => error);
        const current = this.offlineCategories.find((category) => category.id === id);
        if (!current) return throwError(() => new Error(`Category ${id} was not found.`));
        const updated = { ...current, ...changes };
        this.offlineCategories = this.offlineCategories.map((category) => category.id === id ? updated : category);
        return of(updated);
      }),
      tap((updated) => this.categoryState.update((categories) => categories.map((category) => category.id === id ? updated : category))),
    );
  }

  deleteCategory(id: string): Observable<void> {
    return this.http.delete<ApiResponse<null>>(`${API_URL}/categories/${encodeURIComponent(id)}`).pipe(
      catchError((error: HttpErrorResponse) => {
        if (error.status !== 0) return throwError(() => error);
        this.offlineCategories = this.offlineCategories.filter((category) => category.id !== id);
        return of({ data: null });
      }),
      tap(() => this.categoryState.update((categories) => categories.filter((category) => category.id !== id))),
      map(() => undefined),
    );
  }

  private fallback<T>(error: HttpErrorResponse, value: T): Observable<T> {
    return error.status === 0 ? of(value) : throwError(() => error);
  }
}
