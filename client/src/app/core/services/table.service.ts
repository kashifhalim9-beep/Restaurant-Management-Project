import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, map, Observable, of, tap, throwError } from 'rxjs';
import { ApiResponse, RestaurantTable } from '../models';
import { API_URL } from './api.constants';

const sampleTables: RestaurantTable[] = [
  { id: 'table-1', name: '01', capacity: 2, status: 'available', section: 'Main room' },
  { id: 'table-2', name: '02', capacity: 2, status: 'available', section: 'Main room' },
  { id: 'table-3', name: '03', capacity: 4, status: 'occupied', section: 'Main room', orderId: 'order-1' },
  { id: 'table-4', name: '04', capacity: 4, status: 'reserved', section: 'Window' },
  { id: 'table-5', name: '05', capacity: 6, status: 'billed', section: 'Window' },
  { id: 'table-6', name: '06', capacity: 4, status: 'available', section: 'Patio' },
];

@Injectable({ providedIn: 'root' })
export class TableService {
  private readonly http = inject(HttpClient);
  private readonly state = signal<RestaurantTable[]>([]);
  private offlineTables = [...sampleTables];

  readonly tables = this.state.asReadonly();
  readonly availableTables = computed(() => this.state().filter((table) => table.status === 'available'));

  load(): Observable<void> {
    return this.http.get<ApiResponse<RestaurantTable[]>>(`${API_URL}/tables`).pipe(
      map(({ data }) => data),
      catchError((error: HttpErrorResponse) => this.fallback(error, this.offlineTables)),
      tap((tables) => this.state.set(tables)),
      map(() => undefined),
    );
  }

  create(table: Omit<RestaurantTable, 'id'>): Observable<RestaurantTable> {
    return this.http.post<ApiResponse<RestaurantTable>>(`${API_URL}/tables`, table).pipe(
      map(({ data }) => data),
      catchError((error: HttpErrorResponse) => {
        if (error.status !== 0) return throwError(() => error);
        const created = { ...table, id: `offline-${Date.now()}` };
        this.offlineTables = [...this.offlineTables, created];
        return of(created);
      }),
      tap((created) => this.state.update((tables) => [...tables, created])),
    );
  }

  update(id: string, changes: Partial<RestaurantTable>): Observable<RestaurantTable> {
    return this.http.put<ApiResponse<RestaurantTable>>(`${API_URL}/tables/${encodeURIComponent(id)}`, changes).pipe(
      map(({ data }) => data),
      catchError((error: HttpErrorResponse) => {
        if (error.status !== 0) return throwError(() => error);
        const current = this.offlineTables.find((table) => table.id === id);
        if (!current) return throwError(() => new Error(`Table ${id} was not found.`));
        const updated = { ...current, ...changes };
        this.offlineTables = this.offlineTables.map((table) => table.id === id ? updated : table);
        return of(updated);
      }),
      tap((updated) => this.state.update((tables) => tables.map((table) => table.id === id ? updated : table))),
    );
  }

  delete(id: string): Observable<void> {
    return this.http.delete<ApiResponse<null>>(`${API_URL}/tables/${encodeURIComponent(id)}`).pipe(
      catchError((error: HttpErrorResponse) => {
        if (error.status !== 0) return throwError(() => error);
        this.offlineTables = this.offlineTables.filter((table) => table.id !== id);
        return of({ data: null });
      }),
      tap(() => this.state.update((tables) => tables.filter((table) => table.id !== id))),
      map(() => undefined),
    );
  }

  private fallback<T>(error: HttpErrorResponse, value: T): Observable<T> {
    return error.status === 0 ? of(value) : throwError(() => error);
  }
}
