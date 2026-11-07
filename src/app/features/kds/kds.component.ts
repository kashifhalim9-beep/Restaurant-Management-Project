import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { Order, OrderStatus } from '../../core/models';
import { OrderService } from '../../core/services/order.service';
import { apiErrorMessage } from '../../core/services/api-error';

@Component({
  selector: 'app-kds',
  standalone: true,
  imports: [DatePipe],
  templateUrl: './kds.component.html',
  styleUrl: './kds.component.css',
})
export class KdsComponent implements OnInit {
  readonly orders = inject(OrderService);
  readonly now = signal(Date.now());
  readonly error = signal('');
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.refresh();
    const timer = window.setInterval(() => {
      this.now.set(Date.now());
      this.refresh();
    }, 30_000);
    this.destroyRef.onDestroy(() => window.clearInterval(timer));
  }

  inColumn(status: OrderStatus): Order[] {
    return this.orders.kitchenOrders().filter((order) => order.status === status);
  }

  elapsedMinutes(order: Order): number {
    return Math.max(0, Math.floor((this.now() - new Date(order.createdAt).getTime()) / 60_000));
  }

  transition(order: Order): void {
    const next: Partial<Record<OrderStatus, OrderStatus>> = { pending: 'preparing', preparing: 'ready', ready: 'served' };
    const status = next[order.status];
    if (!status) return;
    this.error.set('');
    this.orders.updateStatus(order.id, status).subscribe({
      error: (error: unknown) => this.error.set(apiErrorMessage(error)),
    });
  }

  refresh(): void {
    this.orders.load().subscribe({
      error: (error: unknown) => this.error.set(apiErrorMessage(error)),
    });
  }
}
