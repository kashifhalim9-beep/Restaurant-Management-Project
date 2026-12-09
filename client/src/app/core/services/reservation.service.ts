import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, map, Observable, of, tap, throwError } from 'rxjs';
import { ApiResponse, Reservation } from '../models';
import { API_URL } from './api.constants';

@Injectable({ providedIn: 'root' })
export class ReservationService {
  private readonly http = inject(HttpClient);
  private readonly state = signal<Reservation[]>([]);
  private offlineStore: Reservation[] = [];

  readonly reservations = this.state.asReadonly();

  load(): Observable<void> {
    return this.http.get<ApiResponse<Reservation[]>>(`${API_URL}/reservations`).pipe(
      map(({ data }) => data),
      catchError((error: HttpErrorResponse) => error.status === 0 ? of(this.offlineStore) : throwError(() => error)),
      tap((items) => this.state.set(items)),
      map(() => undefined),
    );
  }

  create(value: Omit<Reservation, 'id'>): Observable<Reservation> {
    return this.http.post<ApiResponse<Reservation>>(`${API_URL}/reservations`, value).pipe(
      map(({ data }) => data),
      catchError((error: HttpErrorResponse) => {
        if (error.status !== 0) return throwError(() => error);
        const created = { ...value, id: `offline-${Date.now()}` };
        this.offlineStore = [...this.offlineStore, created];
        return of(created);
      }),
      tap((item) => this.state.update((items) => [...items, item])),
    );
  }

  update(id: string, value: Partial<Reservation>): Observable<Reservation> {
    return this.http.put<ApiResponse<Reservation>>(`${API_URL}/reservations/${encodeURIComponent(id)}`, value).pipe(
      map(({ data }) => data),
      catchError((error: HttpErrorResponse) => {
        if (error.status !== 0) return throwError(() => error);
        const current = this.offlineStore.find((item) => item.id === id);
        if (!current) return throwError(() => new Error(`Reservation ${id} was not found.`));
        const updated = { ...current, ...value };
        this.offlineStore = this.offlineStore.map((item) => item.id === id ? updated : item);
        return of(updated);
      }),
      tap((updated) => this.state.update((items) => items.map((item) => item.id === id ? updated : item))),
    );
  }

  delete(id: string): Observable<void> {
    return this.http.delete<ApiResponse<null>>(`${API_URL}/reservations/${encodeURIComponent(id)}`).pipe(
      catchError((error: HttpErrorResponse) => {
        if (error.status !== 0) return throwError(() => error);
        this.offlineStore = this.offlineStore.filter((item) => item.id !== id);
        return of({ data: null });
      }),
      tap(() => this.state.update((items) => items.filter((item) => item.id !== id))),
      map(() => undefined),
    );
  }
}
