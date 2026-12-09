import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Invoice, Order, PaymentMethod } from '../../core/models';
import { apiErrorMessage } from '../../core/services/api-error';
import { BillingService } from '../../core/services/billing.service';
import { OrderService } from '../../core/services/order.service';
import { TableService } from '../../core/services/table.service';

@Component({
  selector: 'app-billing',
  standalone: true,
  imports: [CurrencyPipe, DatePipe, FormsModule],
  templateUrl: './billing.component.html',
  styleUrl: './billing.component.css',
})
export class BillingComponent implements OnInit {
  readonly orders = inject(OrderService);
  readonly billing = inject(BillingService);
  private readonly tables = inject(TableService);
  readonly method = signal<PaymentMethod>('credit_card');
  readonly receipt = signal<Invoice | null>(null);
  readonly busyOrder = signal('');
  readonly error = signal('');
  readonly activeOrders = computed(() => this.orders.orders().filter((order) => !['served', 'cancelled'].includes(order.status)));

  ngOnInit(): void {
    this.orders.load().subscribe({ error: (error: unknown) => this.error.set(apiErrorMessage(error)) });
    this.billing.load().subscribe({ error: (error: unknown) => this.error.set(apiErrorMessage(error)) });
  }

  invoiceFor(order: Order): Invoice | undefined {
    return this.billing.invoices().filter((invoice) => invoice.orderId === order.id).at(-1);
  }

  balance(order: Order): number {
    const invoice = this.invoiceFor(order);
    if (invoice?.status === 'paid') return 0;
    return invoice && ['unpaid', 'partial'].includes(invoice.status) ? this.billing.balance(invoice) : order.total;
  }

  process(order: Order): void {
    if (this.busyOrder()) return;
    this.error.set('');
    this.busyOrder.set(order.id);
    this.billing.checkout(order.id, this.method(), this.balance(order)).subscribe({
      next: (invoice) => {
        this.receipt.set(invoice);
        this.busyOrder.set('');
        this.orders.load().subscribe({ error: (error: unknown) => this.error.set(apiErrorMessage(error)) });
        this.tables.load().subscribe({ error: (error: unknown) => this.error.set(apiErrorMessage(error)) });
      },
      error: (error: unknown) => {
        this.error.set(apiErrorMessage(error));
        this.busyOrder.set('');
      },
    });
  }

  voidInvoice(invoice: Invoice): void {
    if (!window.confirm(`Void invoice ${invoice.id.slice(-6)}?`)) return;
    this.billing.updateInvoice(invoice.id, { status: 'void' }).subscribe({
      error: (error: unknown) => this.error.set(apiErrorMessage(error)),
    });
  }

  removeInvoice(invoice: Invoice): void {
    if (!window.confirm(`Delete unpaid invoice ${invoice.id.slice(-6)}?`)) return;
    this.billing.deleteInvoice(invoice.id).subscribe({
      error: (error: unknown) => this.error.set(apiErrorMessage(error)),
    });
  }

  printReceipt(): void {
    window.print();
  }

  methodLabel(method: PaymentMethod): string {
    return {
      cash: 'Cash',
      upi: 'UPI',
      qr_code: 'QR Code',
      debit_card: 'Debit Card',
      credit_card: 'Credit Card',
      net_banking: 'Net Banking',
      card: 'Credit Card',
    }[method];
  }
}
