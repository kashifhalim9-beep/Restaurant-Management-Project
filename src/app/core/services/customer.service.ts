import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { map, Observable, tap } from 'rxjs';
import { ApiResponse, Invoice, Order, PaymentMethod } from '../models';
import { API_URL } from './api.constants';

interface CustomerOrders {
  orders: Order[];
  invoices: Invoice[];
}

interface CustomerOrderResponse {
  order: Order;
  invoice: Invoice;
}

interface CustomerPaymentResponse {
  payment: { id: string; invoiceId: string; amount: number; method: PaymentMethod; paidAt: string; demo: boolean };
  invoice: Invoice;
}

@Injectable({ providedIn: 'root' })
export class CustomerService {
  private readonly http = inject(HttpClient);
  private readonly orderState = signal<Order[]>([]);
  private readonly invoiceState = signal<Invoice[]>([]);
  readonly orders = this.orderState.asReadonly();
  readonly invoices = this.invoiceState.asReadonly();

  loadOrders(): Observable<void> {
    return this.http.get<ApiResponse<CustomerOrders>>(`${API_URL}/customer/orders`).pipe(
      map(({ data }) => data),
      tap(({ orders, invoices }) => {
        this.orderState.set(orders);
        this.invoiceState.set(invoices);
      }),
      map(() => undefined),
    );
  }

  placeOrder(items: Array<{ menuItemId: string; quantity: number }>, supplyStateCode: string): Observable<CustomerOrderResponse> {
    return this.http.post<ApiResponse<CustomerOrderResponse>>(`${API_URL}/customer/orders`, { items, supplyStateCode }).pipe(
      map(({ data }) => data),
      tap(({ order, invoice }) => {
        this.orderState.update((orders) => [order, ...orders]);
        this.invoiceState.update((invoices) => [invoice, ...invoices]);
      }),
    );
  }

  pay(invoiceId: string, method: PaymentMethod): Observable<CustomerPaymentResponse> {
    return this.http.post<ApiResponse<CustomerPaymentResponse>>(
      `${API_URL}/customer/invoices/${encodeURIComponent(invoiceId)}/payments`,
      { method },
    ).pipe(
      map(({ data }) => data),
      tap(({ invoice }) => this.invoiceState.update((invoices) =>
        invoices.map((current) => current.id === invoice.id ? invoice : current),
      )),
    );
  }

  invoiceFor(orderId: string): Invoice | undefined {
    return this.invoiceState().find((invoice) => invoice.orderId === orderId);
  }
}
