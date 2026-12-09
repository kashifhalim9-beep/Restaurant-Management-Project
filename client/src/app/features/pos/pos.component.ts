import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/services/auth.service';
import { BillingService } from '../../core/services/billing.service';
import { MenuService } from '../../core/services/menu.service';
import { OrderService } from '../../core/services/order.service';
import { TableService } from '../../core/services/table.service';
import { MenuItem, OrderItem, PaymentMethod, RestaurantTable } from '../../core/models';
import { apiErrorMessage } from '../../core/services/api-error';
import { menuPhoto } from '../../core/services/menu-photo';

@Component({
  selector: 'app-pos',
  standalone: true,
  imports: [CurrencyPipe, FormsModule],
  templateUrl: './pos.component.html',
  styleUrl: './pos.component.css',
})
export class PosComponent implements OnInit {
  readonly menu = inject(MenuService);
  readonly menuImageFor = menuPhoto;
  readonly tables = inject(TableService);
  readonly orders = inject(OrderService);
  readonly auth = inject(AuthService);
  private readonly billing = inject(BillingService);
  readonly cart = signal<OrderItem[]>([]);
  readonly selectedCategory = signal('all');
  readonly selectedTableId = signal('');
  readonly search = signal('');
  readonly busy = signal(false);
  readonly toast = signal('');
  readonly splitOpen = signal(false);
  readonly splitCount = signal(2);
  readonly splitPaid = signal(0);
  readonly paymentMethod = signal<PaymentMethod>('credit_card');
  readonly lastOrderId = signal<string | null>(null);
  readonly filteredItems = computed(() => {
    const category = this.selectedCategory();
    const search = this.search().trim().toLowerCase();
    return this.menu.availableItems().filter((item) =>
      (category === 'all' || item.categoryId === category) &&
      (!search || `${item.name} ${item.description}`.toLowerCase().includes(search)),
    );
  });
  readonly subtotal = computed(() => this.cart().reduce((sum, item) => sum + item.unitPrice * item.quantity, 0));
  readonly tax = computed(() => this.cart().reduce((sum, item) => sum + item.unitPrice * item.quantity * item.taxRate, 0));
  readonly serviceCharge = computed(() => this.subtotal() * 0.1);
  readonly total = computed(() => this.subtotal() + this.tax() + this.serviceCharge());

  ngOnInit(): void {
    this.menu.load().subscribe({ error: (error: unknown) => this.notify(this.errorMessage(error)) });
    this.tables.load().subscribe({ error: (error: unknown) => this.notify(this.errorMessage(error)) });
    this.orders.load().subscribe({ error: (error: unknown) => this.notify(this.errorMessage(error)) });
  }

  addItem(item: MenuItem): void {
    this.cart.update((items) => {
      const current = items.find((entry) => entry.menuItemId === item.id);
      if (current) return items.map((entry) => entry.menuItemId === item.id ? { ...entry, quantity: entry.quantity + 1 } : entry);
      return [...items, { menuItemId: item.id, name: item.name, quantity: 1, unitPrice: item.price, taxRate: item.taxRate, notes: '' }];
    });
  }

  changeQuantity(id: string, delta: number): void {
    this.cart.update((items) => items
      .map((item) => item.menuItemId === id ? { ...item, quantity: item.quantity + delta } : item)
      .filter((item) => item.quantity > 0));
  }

  updateNote(id: string, notes: string): void {
    this.cart.update((items) => items.map((item) => item.menuItemId === id ? { ...item, notes } : item));
  }

  categoryName(id: string): string {
    return this.menu.categories().find((category) => category.id === id)?.name ?? 'Menu';
  }

  sendToKitchen(): void {
    const table = this.selectedTable();
    if (!table || !this.cart().length || this.busy()) return;
    this.busy.set(true);
    this.orders.createOrder({
      tableId: table.id,
      tableName: table.name,
      items: this.cart().map((item) => ({ ...item })),
      createdBy: this.auth.user()?.id ?? 'staff',
    }).subscribe({
      next: (order) => {
        this.lastOrderId.set(order.id);
        this.cart.set([]);
        this.selectedTableId.set('');
        this.splitPaid.set(0);
        this.tables.load().subscribe({ error: (error: unknown) => this.notify(this.errorMessage(error)) });
        this.notify(`Order ${order.id.slice(-6)} sent to the kitchen`);
        this.busy.set(false);
      },
      error: (error: unknown) => {
        this.notify(this.errorMessage(error));
        this.busy.set(false);
      },
    });
  }

  splitAmount(): number {
    const remaining = this.orderTotal() - this.splitPaid();
    return Math.min(Math.round((this.orderTotal() / Math.max(2, this.splitCount())) * 100) / 100, Math.round(remaining * 100) / 100);
  }

  processPayment(): void {
    const orderId = this.lastOrderId();
    if (!this.auth.hasAnyRole(['admin', 'cashier'])) {
      this.notify('Only an admin or cashier can process payments.');
      return;
    }
    if (!orderId || this.busy()) {
      this.notify('Send an order to the kitchen before processing payment.');
      return;
    }
    this.busy.set(true);
    this.billing.checkout(orderId, this.paymentMethod(), this.orderTotal() - this.splitPaid()).subscribe({
      next: (invoice) => {
        if (invoice.status === 'paid') {
          this.lastOrderId.set(null);
          this.tables.load().subscribe({ error: (error: unknown) => this.notify(this.errorMessage(error)) });
          this.notify(`Demo payment recorded; no money was transferred · receipt ${invoice.id.slice(-6)}`);
        } else {
          this.notify('Demo payment recorded; no money was transferred. The invoice still has a balance.');
        }
        this.busy.set(false);
      },
      error: (error: unknown) => {
        this.notify(this.errorMessage(error));
        this.busy.set(false);
      },
    });
  }

  processSplitPayment(): void {
    const orderId = this.lastOrderId();
    const amount = this.splitAmount();
    if (!orderId || amount <= 0 || this.busy()) return;
    this.busy.set(true);
    this.billing.checkout(orderId, this.paymentMethod(), amount).subscribe({
      next: (invoice) => {
        this.splitPaid.update((paid) => Math.round((paid + amount) * 100) / 100);
        this.tables.load().subscribe({ error: (error: unknown) => this.notify(this.errorMessage(error)) });
        if (invoice.status === 'paid') {
          this.lastOrderId.set(null);
          this.splitOpen.set(false);
          this.notify(`Demo payment recorded; no money was transferred · receipt ${invoice.id.slice(-6)}`);
        } else {
          this.notify(`Demo guest payment of ₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} recorded; no money was transferred.`);
        }
        this.busy.set(false);
      },
      error: (error: unknown) => {
        this.notify(this.errorMessage(error));
        this.busy.set(false);
      },
    });
  }

  selectedTable(): RestaurantTable | undefined {
    return this.tables.tables().find((table) => table.id === this.selectedTableId());
  }

  orderTotal(): number {
    return this.orders.orders().find((order) => order.id === this.lastOrderId())?.total ?? this.total();
  }

  private notify(message: string): void {
    this.toast.set(message);
    window.setTimeout(() => this.toast.set(''), 3500);
  }

  private errorMessage(error: unknown): string {
    return apiErrorMessage(error);
  }
}
