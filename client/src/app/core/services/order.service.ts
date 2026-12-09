import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, map, Observable, of, tap, throwError } from 'rxjs';
import { ApiResponse, Order, OrderItem, OrderStatus } from '../models';
import { API_URL } from './api.constants';

const offlineOrders: Order[] = [];

export type NewOrder = Pick<Order, 'tableId' | 'tableName' | 'items' | 'createdBy'>;

@Injectable({ providedIn: 'root' })
export class OrderService {
  private readonly http = inject(HttpClient);
  private readonly state = signal<Order[]>([]);
  private offlineStore = [...offlineOrders];

  readonly orders = this.state.asReadonly();
  readonly activeOrders = computed(() => this.state().filter((order) => !['served', 'cancelled'].includes(order.status)));
  readonly kitchenOrders = computed(() => this.activeOrders().filter((order) => ['pending', 'preparing', 'ready'].includes(order.status)));

  load(): Observable<void> {
    return this.http.get<ApiResponse<Order[]>>(`${API_URL}/orders`).pipe(
      map(({ data }) => data),
      catchError((error: HttpErrorResponse) => this.fallback(error, this.offlineStore)),
      tap((orders) => this.state.set(orders)),
      map(() => undefined),
    );
  }

  createOrder(input: NewOrder): Observable<Order> {
    return this.http.post<ApiResponse<Order>>(`${API_URL}/orders`, input).pipe(
      map(({ data }) => data),
      catchError((error: HttpErrorResponse) => {
        if (error.status !== 0) return throwError(() => error);
        const subtotal = this.subtotal(input.items);
        const tax = this.tax(input.items);
        const createdAt = new Date().toISOString();
        const created: Order = {
          ...input,
          id: `offline-${Date.now()}`,
          status: 'pending',
          subtotal,
          tax,
          serviceCharge: subtotal * 0.1,
          total: subtotal + tax + subtotal * 0.1,
          createdAt,
          updatedAt: createdAt,
        };
        this.offlineStore = [created, ...this.offlineStore];
        return of(created);
      }),
      tap((order) => this.state.update((orders) => [order, ...orders])),
    );
  }

  updateOrder(id: string, changes: Partial<Order>): Observable<Order> {
    return this.http.put<ApiResponse<Order>>(`${API_URL}/orders/${encodeURIComponent(id)}`, changes).pipe(
      map(({ data }) => data),
      catchError((error: HttpErrorResponse) => {
        if (error.status !== 0) return throwError(() => error);
        const current = this.offlineStore.find((order) => order.id === id);
        if (!current) return throwError(() => new Error(`Order ${id} was not found.`));
        const updated = { ...current, ...changes, updatedAt: new Date().toISOString() };
        this.offlineStore = this.offlineStore.map((order) => order.id === id ? updated : order);
        return of(updated);
      }),
      tap((updated) => this.state.update((orders) => orders.map((order) => order.id === id ? updated : order))),
    );
  }

  updateStatus(id: string, status: OrderStatus): Observable<Order> {
    return this.updateOrder(id, { status });
  }

  deleteOrder(id: string): Observable<void> {
    return this.http.delete<ApiResponse<null>>(`${API_URL}/orders/${encodeURIComponent(id)}`).pipe(
      catchError((error: HttpErrorResponse) => {
        if (error.status !== 0) return throwError(() => error);
        this.offlineStore = this.offlineStore.filter((order) => order.id !== id);
        return of({ data: null });
      }),
      tap(() => this.state.update((orders) => orders.filter((order) => order.id !== id))),
      map(() => undefined),
    );
  }

  private fallback<T>(error: HttpErrorResponse, value: T): Observable<T> {
    return error.status === 0 ? of(value) : throwError(() => error);
  }

  private subtotal(items: OrderItem[]): number {
    return items.reduce((total, item) => total + item.quantity * item.unitPrice, 0);
  }

  private tax(items: OrderItem[]): number {
    return items.reduce((total, item) => total + item.quantity * item.unitPrice * item.taxRate, 0);
  }
}
