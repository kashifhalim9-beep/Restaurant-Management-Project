import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, forkJoin, map, Observable, of, switchMap, tap, throwError } from 'rxjs';
import { ApiResponse, Invoice, Payment, PaymentMethod } from '../models';
import { API_URL } from './api.constants';

@Injectable({ providedIn: 'root' })
export class BillingService {
  private readonly http = inject(HttpClient);
  private readonly invoiceState = signal<Invoice[]>([]);
  private readonly paymentState = signal<Payment[]>([]);

  readonly invoices = this.invoiceState.asReadonly();
  readonly payments = this.paymentState.asReadonly();

  load(): Observable<void> {
    return forkJoin({
      invoices: this.http.get<ApiResponse<Invoice[]>>(`${API_URL}/invoices`).pipe(
        map(({ data }) => data),
        catchError((error: HttpErrorResponse) => error.status === 0 ? of([]) : throwError(() => error)),
      ),
      payments: this.http.get<ApiResponse<Payment[]>>(`${API_URL}/payments`).pipe(
        map(({ data }) => data),
        catchError((error: HttpErrorResponse) => error.status === 0 ? of([]) : throwError(() => error)),
      ),
    }).pipe(
      tap(({ invoices, payments }) => {
        this.invoiceState.set(invoices);
        this.paymentState.set(payments);
      }),
      map(() => undefined),
    );
  }

  checkout(orderId: string, method: PaymentMethod, amount?: number): Observable<Invoice> {
    return this.http.post<ApiResponse<Invoice>>(`${API_URL}/invoices`, { orderId }).pipe(
      map(({ data }) => data),
      switchMap((invoice) => this.http.get<ApiResponse<Payment[]>>(`${API_URL}/payments`).pipe(
        map(({ data }) => data),
        tap((payments) => this.paymentState.set(payments)),
        switchMap((payments) => {
          const paid = payments.filter((payment) => payment.invoiceId === invoice.id).reduce((sum, payment) => sum + payment.amount, 0);
          const balance = Math.max(0, Math.round((invoice.total - paid) * 100) / 100);
          return this.http.post<ApiResponse<unknown>>(`${API_URL}/payments`, {
            invoiceId: invoice.id,
            amount: amount ?? balance,
            method,
          }).pipe(
            switchMap(() => forkJoin({
              invoice: this.http.get<ApiResponse<Invoice>>(`${API_URL}/invoices/${encodeURIComponent(invoice.id)}`).pipe(map(({ data }) => data)),
              payments: this.http.get<ApiResponse<Payment[]>>(`${API_URL}/payments`).pipe(map(({ data }) => data)),
            })),
            tap((result) => {
              this.invoiceState.update((invoices) => invoices.some((entry) => entry.id === result.invoice.id)
                ? invoices.map((entry) => entry.id === result.invoice.id ? result.invoice : entry)
                : [result.invoice, ...invoices]);
              this.paymentState.set(result.payments);
            }),
            map(({ invoice: updated }) => updated),
          );
        }),
      )),
    );
  }

  updateInvoice(id: string, changes: Partial<Invoice>): Observable<Invoice> {
    return this.http.put<ApiResponse<Invoice>>(`${API_URL}/invoices/${encodeURIComponent(id)}`, changes).pipe(
      map(({ data }) => data),
      tap((updated) => this.invoiceState.update((invoices) => invoices.map((invoice) => invoice.id === id ? updated : invoice))),
    );
  }

  deleteInvoice(id: string): Observable<void> {
    return this.http.delete<ApiResponse<null>>(`${API_URL}/invoices/${encodeURIComponent(id)}`).pipe(
      tap(() => this.invoiceState.update((invoices) => invoices.filter((invoice) => invoice.id !== id))),
      map(() => undefined),
    );
  }

  balance(invoice: Invoice): number {
    const paid = this.paymentState().filter((payment) => payment.invoiceId === invoice.id).reduce((sum, payment) => sum + payment.amount, 0);
    return Math.max(0, Math.round((invoice.total - paid) * 100) / 100);
  }
}
