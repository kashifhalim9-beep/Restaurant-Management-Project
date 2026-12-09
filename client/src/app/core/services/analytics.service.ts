import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, map, Observable, of, tap, throwError } from 'rxjs';
import { ApiResponse } from '../models';
import { API_URL } from './api.constants';

export interface AnalyticsSummary {
  revenue: number;
  totalOrders: number;
  averageTicket: number;
  occupancyRate: number;
  topSellingItems: Array<{ name: string; quantity: number }>;
}

const emptySummary: AnalyticsSummary = { revenue: 0, totalOrders: 0, averageTicket: 0, occupancyRate: 0, topSellingItems: [] };

@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private readonly http = inject(HttpClient);
  private readonly state = signal<AnalyticsSummary>(emptySummary);
  readonly summary = this.state.asReadonly();

  load(): Observable<void> {
    return this.http.get<ApiResponse<AnalyticsSummary>>(`${API_URL}/analytics/summary`).pipe(
      map(({ data }) => data),
      catchError((error: HttpErrorResponse) => error.status === 0 ? of(emptySummary) : throwError(() => error)),
      tap((summary) => this.state.set(summary)),
      map(() => undefined),
    );
  }
}
