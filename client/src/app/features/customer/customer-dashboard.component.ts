import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { MenuItem, PaymentMethod, RestaurantTable } from '../../core/models';
import { apiErrorMessage } from '../../core/services/api-error';
import { CustomerService } from '../../core/services/customer.service';
import { AuthService } from '../../core/services/auth.service';
import { MenuService } from '../../core/services/menu.service';
import { menuPhoto } from '../../core/services/menu-photo';

@Component({
  selector: 'app-customer-dashboard',
  standalone: true,
  imports: [CurrencyPipe, DatePipe, FormsModule],
  template: `
    <section class="customer-page">
      <header class="welcome">
        <p class="eyebrow">CUSTOMER PORTAL · ORDER ONLINE</p>
        <h1>Welcome, {{ customerName() }}</h1>
        <p>Browse the menu, book a table, place an order, and follow its progress.</p>
      </header>
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      @if (notice()) { <p class="notice" role="status">{{ notice() }}</p> }
      <nav class="tabs" aria-label="Customer portal">
        <button [class.active]="view() === 'menu'" (click)="view.set('menu')">Browse menu</button>
        <button [class.active]="view() === 'cart'" (click)="view.set('cart')">Cart ({{ cartCount() }})</button>
        <button [class.active]="view() === 'book'" (click)="view.set('book')">Book a table</button>
        <button [class.active]="view() === 'reservations'" (click)="view.set('reservations')">My reservations ({{ customer.reservations().length }})</button>
        <button [class.active]="view() === 'orders'" (click)="view.set('orders')">Order history ({{ customer.orders().length }})</button>
      </nav>

      @if (view() === 'menu') {
        <div class="categories" aria-label="Menu categories">
          <button [class.active]="category() === 'all'" (click)="category.set('all')">All items</button>
          @for (item of menu.categories(); track item.id) {
            <button [class.active]="category() === item.id" (click)="category.set(item.id)">{{ item.name }}</button>
          }
        </div>
        <a class="photo-credit-link" href="/assets/menu/photo-credits.html" target="_blank" rel="noopener">Photo credits</a>
        <div class="menu-grid">
          @for (item of visibleItems(); track item.id) {
            <article class="menu-card">
              <img class="menu-photo" [src]="menuImageFor(item)" [alt]="item.name" loading="lazy" decoding="async">
              <span class="category">{{ categoryName(item.categoryId) }}</span>
              <h2>{{ item.name }}</h2>
              <p>{{ item.description }}</p>
              @if (item.allergens.length) { <small class="allergens">Contains · {{ item.allergens.join(', ') }}</small> }
              <div class="menu-bottom"><strong>{{ item.price | currency:'INR':'symbol':'1.2-2':'en-IN' }}</strong><button (click)="add(item)">Add to cart</button></div>
            </article>
          } @empty { <p class="empty">There are no available menu items in this category.</p> }
        </div>
      }

      @if (view() === 'cart') {
        <section class="panel">
          <header class="panel-head"><div><h2>Your cart</h2><p>Prices and taxes are confirmed by the restaurant when the order is submitted.</p></div></header>
          @for (entry of cartItems(); track entry.item.id) {
            <article class="cart-row">
              <div><strong>{{ entry.item.name }}</strong><small>{{ entry.item.price | currency:'INR':'symbol':'1.2-2':'en-IN' }} each</small></div>
              <div class="quantity"><button aria-label="Remove one" (click)="decrease(entry.item)">−</button><span>{{ entry.quantity }}</span><button aria-label="Add one" (click)="add(entry.item)">+</button><button class="remove" (click)="remove(entry.item)">Remove</button></div>
            </article>
          } @empty { <p class="empty">Your cart is empty. Browse the menu to add items.</p> }
          @if (cartCount()) {
            <label class="state-select">State for GST
              <select [ngModel]="supplyStateCode()" (ngModelChange)="supplyStateCode.set($event)">
                @for (state of indianStates; track state.code) { <option [value]="state.code">{{ state.name }}</option> }
              </select>
            </label>
            <button class="primary" [disabled]="placing()" (click)="placeOrder()">{{ placing() ? 'Placing order…' : 'Place order' }}</button>
          }
        </section>
      }

      @if (view() === 'book') {
        <section class="panel">
          <header class="panel-head"><div><h2>Book a table</h2><p>Choose an available table, date and time for your party. Seating is for two hours.</p></div></header>
          @if (customer.availableTables().length) {
            <form class="booking-form" (ngSubmit)="bookTable()">
              <label>Date & time<input name="reservationDate" type="datetime-local" required [(ngModel)]="reservationDate"></label>
              <label>Phone<input name="reservationPhone" type="tel" required minlength="5" maxlength="30" [(ngModel)]="reservationPhone"></label>
              <label>Party size<input name="partySize" type="number" min="1" max="30" required [(ngModel)]="partySize"></label>
              <label>Table
                <select name="tableId" required [(ngModel)]="reservationTableId">
                  <option value="" disabled>Select a table</option>
                  @for (table of bookableTables(); track table.id) {
                    <option [value]="table.id">Table {{ table.name }} · {{ table.capacity }} seats · {{ table.section }}</option>
                  }
                </select>
              </label>
              <label class="booking-notes">Notes (optional)<textarea name="bookingNotes" rows="2" maxlength="500" [(ngModel)]="bookingNotes"></textarea></label>
              @if (!bookableTables().length) { <p class="empty">No available tables have enough seats for this party size.</p> }
              <button class="primary" type="submit" [disabled]="booking() || !bookableTables().length">{{ booking() ? 'Booking…' : 'Confirm table booking' }}</button>
            </form>
          } @else {
            <p class="empty">There are no available tables right now. Please try again later.</p>
          }
        </section>
      }

      @if (view() === 'reservations') {
        <section class="panel">
          <header class="panel-head"><div><h2>My reservations</h2><p>Review your bookings and assigned tables.</p></div></header>
          @for (reservation of customer.reservations(); track reservation.id) {
            <article class="reservation-card">
              <div><strong>Table {{ reservation.tableName ?? '—' }}</strong><small>{{ reservation.date | date:'EEE, dd/MM/yyyy · h:mm a' }}</small></div>
              <div><span>{{ reservation.partySize }} guests</span><small>{{ reservation.phone }}</small></div>
              <span class="reservation-status" [class.cancelled]="reservation.status === 'cancelled'">{{ reservation.status }}</span>
            </article>
          } @empty { <p class="empty">Your table bookings will appear here.</p> }
        </section>
      }

      @if (view() === 'orders') {
        <section class="panel">
          <header class="panel-head"><div><h2>Your orders</h2><p>Track current orders and review previous purchases.</p></div><button class="refresh" (click)="reload()">Refresh</button></header>
          @for (order of customer.orders(); track order.id) {
            <article class="order-card">
              <div class="order-head"><div><strong>Order {{ order.id.slice(0, 8) }}</strong><small>{{ order.createdAt | date:'dd/MM/yyyy, h:mm a' }}</small></div><span class="status" [class.pending]="order.status === 'pending'" [class.preparing]="order.status === 'preparing'" [class.cancelled]="order.status === 'cancelled'">{{ statusLabel(order.status) }}</span></div>
              <ul>@for (item of order.items; track item.menuItemId) { <li>{{ item.quantity }} × {{ item.name }} <span>{{ item.unitPrice * item.quantity | currency:'INR':'symbol':'1.2-2':'en-IN' }}</span></li> }</ul>
              <div class="order-total"><span>Total</span><strong>{{ order.total | currency:'INR':'symbol':'1.2-2':'en-IN' }}</strong></div>
              @if (order.gstType) { <small class="gst-note">{{ order.gstType }} · {{ order.tax | currency:'INR':'symbol':'1.2-2':'en-IN' }} GST</small> }
              @if (customer.invoiceFor(order.id); as invoice) {
                <div class="payment">
                  <span>Payment · {{ invoice.status }}</span>
                  @if (invoice.status === 'unpaid' || invoice.status === 'partial') {
                    <select [ngModel]="paymentMethod()" (ngModelChange)="paymentMethod.set($event)" aria-label="Payment method">
                      <option value="cash">Cash (demo)</option><option value="upi">UPI (demo)</option><option value="qr_code">QR Code (demo)</option><option value="debit_card">Debit Card (demo)</option><option value="credit_card">Credit Card (demo)</option><option value="net_banking">Net Banking (demo)</option>
                    </select>
                    @if (paymentMethod() === 'upi' || paymentMethod() === 'qr_code') { <small class="demo-payment">Demo payment only — Google Pay, PhonePe, Paytm and BHIM UPI are examples. No money will be transferred.</small> }
                    @else { <small class="demo-payment">Demo payment only — no money will be transferred.</small> }
                    @if (paymentMethod() === 'qr_code') { <div class="demo-qr-panel"><div class="demo-qr" role="img" aria-label="Decorative demo QR placeholder; not payable"></div><strong>DEMO QR PLACEHOLDER · NOT PAYABLE</strong></div> }
                    <button class="primary" [disabled]="payingId() === invoice.id" (click)="pay(invoice.id)">{{ payingId() === invoice.id ? 'Processing…' : 'Pay now' }}</button>
                  }
                </div>
              }
            </article>
          } @empty { <p class="empty">Your order history will appear here after your first order.</p> }
        </section>
      }
    </section>
  `,
  styles: [`
    :host{display:block;color:#252923}.customer-page{max-width:1120px;margin:auto;padding:36px 32px}.welcome{background:#fff;border:1px solid #e8ebe4;border-radius:12px;padding:28px;margin-bottom:16px}.eyebrow{margin:0 0 9px;color:#8b9088;font-size:9px;font-weight:700;letter-spacing:1.5px}.welcome h1{margin:0;font:600 27px Georgia,serif}.welcome>p:last-child{margin:9px 0 0;color:#838980;font-size:12px}.tabs{display:flex;gap:7px;overflow:auto;margin:15px 0}.tabs button,.categories button{border:1px solid #e7eae4;border-radius:18px;background:#fff;padding:8px 13px;color:#737a70;font-size:10px;white-space:nowrap;cursor:pointer}.tabs button.active,.categories button.active{border-color:#dbe8d9;background:#edf4ec;color:#426e4a;font-weight:700}.categories{display:flex;gap:7px;overflow-x:auto;margin:13px 0}.menu-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}.menu-card{display:flex;flex-direction:column;min-height:145px;background:#fff;border:1px solid #e8ebe4;border-radius:9px;padding:16px}.category{color:#8b9188;text-transform:uppercase;font-size:8px;letter-spacing:1px}.menu-card h2{margin:8px 0 0;font:600 15px Georgia,serif}.menu-card p{margin:6px 0 9px;color:#838980;font-size:10px;line-height:1.5}.allergens{color:#9a7850;font-size:9px}.menu-bottom{display:flex;align-items:center;justify-content:space-between;margin-top:auto;padding-top:12px;font-size:12px}.menu-bottom button,.refresh{border:1px solid #dfe7dd;border-radius:5px;background:#f6faf5;padding:7px 10px;color:#426e4a;font-size:10px;font-weight:700;cursor:pointer}.panel{background:#fff;border:1px solid #e8ebe4;border-radius:9px;padding:18px}.panel-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}.panel-head h2{margin:0;font:600 17px Georgia,serif}.panel-head p{margin:5px 0 0;color:#8b9188;font-size:10px}.cart-row{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:13px 0;border-top:1px solid #eff0ed}.cart-row strong,.order-head strong{display:block;font:600 12px Georgia,serif}.cart-row small,.order-head small{display:block;margin-top:4px;color:#8b9188;font-size:9px}.quantity{display:flex;align-items:center;gap:8px}.quantity button{border:1px solid #e7eae4;border-radius:4px;background:#fff;padding:4px 8px;cursor:pointer}.quantity .remove{border:0;color:#a5463e;font-size:9px}.primary{border:0;border-radius:6px;padding:10px 13px;background:#426e4a;color:#fff;font-size:10px;font-weight:700;cursor:pointer}.primary:disabled{opacity:.6}.booking-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.booking-form label{display:flex;flex-direction:column;gap:6px;color:#5d645b;font-size:10px;font-weight:700}.booking-form input,.booking-form select,.booking-form textarea{box-sizing:border-box;width:100%;padding:9px;border:1px solid #e3e7e0;border-radius:5px;background:#fff;color:#252923;font:inherit}.booking-form textarea{resize:vertical}.booking-form .booking-notes{grid-column:1/-1}.booking-form .primary{justify-self:start}.reservation-card{display:grid;grid-template-columns:1fr 1fr auto;align-items:center;gap:12px;padding:13px 0;border-top:1px solid #eff0ed;font-size:11px}.reservation-card strong,.reservation-card small{display:block}.reservation-card small{margin-top:4px;color:#8b9188;font-size:9px}.reservation-status{justify-self:end;border-radius:12px;background:#edf4ec;padding:5px 8px;color:#547a55;font-size:9px;text-transform:capitalize}.reservation-status.cancelled{background:#fff0ee;color:#a5463e}.order-card{border:1px solid #edf0ea;border-radius:7px;padding:14px;margin-top:10px}.order-head{display:flex;justify-content:space-between;align-items:center}.status{border-radius:12px;background:#edf4ec;padding:5px 8px;color:#547a55;font-size:9px}.status.pending,.status.preparing{background:#fff4df;color:#9a753b}.status.cancelled{background:#fff0ee;color:#a5463e}.order-card ul{list-style:none;padding:0;margin:13px 0}.order-card li{display:flex;justify-content:space-between;padding:5px 0;color:#62695f;font-size:10px}.order-total,.payment{display:flex;align-items:center;justify-content:space-between;gap:10px;padding-top:10px;border-top:1px solid #eff0ed;font-size:10px}.payment{margin-top:10px;border-top:0}.payment select{border:1px solid #e3e7e0;border-radius:5px;padding:7px;font-size:10px}.notice,.error{padding:10px;border-radius:6px;font-size:11px}.notice{background:#edf5ed;color:#547a55}.error{background:#fff0ee;color:#a5463e}.empty{padding:22px;text-align:center;color:#858c82;font-size:11px}.state-select{display:block;margin:10px 0;color:#5d645b;font-size:10px;font-weight:700}.state-select select{display:block;margin-top:6px;padding:8px;border:1px solid #e3e7e0;border-radius:5px;background:#fff}.gst-note,.demo-payment{display:block;margin:8px 0;color:#796540;font-size:9px}.demo-qr-panel{display:flex;flex-direction:column;align-items:center;gap:7px;padding:12px;border:1px dashed #cbd4c8;border-radius:8px;background:#fff;color:#596756;font-size:9px}.demo-qr{width:80px;height:80px;border:7px solid white;box-shadow:0 0 0 1px #dfe3dc;background-color:#f8faf6;background-image:repeating-conic-gradient(#29362b 0% 25%,#fff 0% 50%);background-size:16px 16px}@media(max-width:600px){.customer-page{padding:22px 14px}.welcome{padding:21px}.welcome h1{font-size:23px}.cart-row{align-items:flex-start;flex-direction:column}.quantity{width:100%}.booking-form{grid-template-columns:1fr}.booking-form .booking-notes{grid-column:auto}.reservation-card{grid-template-columns:1fr auto}.reservation-card>div:nth-child(2){grid-column:1}.reservation-status{grid-column:2;grid-row:1}.panel{padding:13px}}
  `],
})
export class CustomerDashboardComponent implements OnInit {
  readonly menu = inject(MenuService);
  readonly menuImageFor = menuPhoto;
  readonly customer = inject(CustomerService);
  readonly category = signal('all');
  readonly view = signal<'menu' | 'cart' | 'book' | 'reservations' | 'orders'>('menu');
  readonly error = signal('');
  readonly notice = signal('');
  readonly placing = signal(false);
  readonly booking = signal(false);
  readonly payingId = signal('');
  readonly paymentMethod = signal<PaymentMethod>('credit_card');
  readonly supplyStateCode = signal('27');
  readonly indianStates = [
    { code: '01', name: 'Jammu and Kashmir' }, { code: '02', name: 'Himachal Pradesh' },
    { code: '03', name: 'Punjab' }, { code: '04', name: 'Chandigarh' },
    { code: '05', name: 'Uttarakhand' }, { code: '06', name: 'Haryana' },
    { code: '07', name: 'Delhi' }, { code: '08', name: 'Rajasthan' },
    { code: '09', name: 'Uttar Pradesh' }, { code: '10', name: 'Bihar' },
    { code: '11', name: 'Sikkim' }, { code: '12', name: 'Arunachal Pradesh' },
    { code: '13', name: 'Nagaland' }, { code: '14', name: 'Manipur' },
    { code: '15', name: 'Mizoram' }, { code: '16', name: 'Tripura' },
    { code: '17', name: 'Meghalaya' }, { code: '18', name: 'Assam' },
    { code: '19', name: 'West Bengal' }, { code: '20', name: 'Jharkhand' },
    { code: '21', name: 'Odisha' }, { code: '22', name: 'Chhattisgarh' },
    { code: '23', name: 'Madhya Pradesh' }, { code: '24', name: 'Gujarat' },
    { code: '26', name: 'Dadra and Nagar Haveli and Daman and Diu' },
    { code: '27', name: 'Maharashtra' },
    { code: '29', name: 'Karnataka' }, { code: '30', name: 'Goa' },
    { code: '31', name: 'Lakshadweep' }, { code: '32', name: 'Kerala' },
    { code: '33', name: 'Tamil Nadu' }, { code: '34', name: 'Puducherry' },
    { code: '35', name: 'Andaman and Nicobar Islands' }, { code: '36', name: 'Telangana' },
    { code: '37', name: 'Andhra Pradesh' }, { code: '38', name: 'Ladakh' },
  ];
  readonly cart = signal<Record<string, number>>({});
  reservationDate = this.defaultReservationDate();
  reservationPhone = '';
  partySize = 2;
  reservationTableId = '';
  bookingNotes = '';
  readonly bookableTables = computed(() => this.customer.availableTables().filter((table) =>
    table.status === 'available' && table.capacity >= Number(this.partySize),
  ));
  readonly visibleItems = computed(() => this.menu.availableItems().filter((item) =>
    this.category() === 'all' || item.categoryId === this.category(),
  ));
  readonly cartItems = computed(() => Object.entries(this.cart()).flatMap(([id, quantity]) => {
    const item = this.menu.items().find((candidate) => candidate.id === id);
    return item && quantity > 0 ? [{ item, quantity }] : [];
  }));
  readonly cartCount = computed(() => Object.values(this.cart()).reduce((sum, quantity) => sum + quantity, 0));
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  readonly customerName = computed(() => this.auth.user()?.name ?? 'there');

  ngOnInit(): void {
    if (this.route.snapshot.queryParamMap.get('registered') === '1') {
      this.notice.set('Your customer account was created successfully.');
    }
    this.menu.load().subscribe({ error: (error: unknown) => this.showError(error) });
    this.reload();
    this.customer.loadAvailableTables().subscribe({ error: (error: unknown) => this.showError(error) });
    this.customer.loadReservations().subscribe({ error: (error: unknown) => this.showError(error) });
  }

  categoryName(id: string): string {
    return this.menu.categories().find((item) => item.id === id)?.name ?? 'Menu';
  }

  add(item: MenuItem): void {
    this.cart.update((cart) => ({ ...cart, [item.id]: (cart[item.id] ?? 0) + 1 }));
    this.notice.set(`${item.name} added to cart.`);
    this.error.set('');
  }

  decrease(item: MenuItem): void {
    this.cart.update((cart) => {
      const quantity = (cart[item.id] ?? 0) - 1;
      if (quantity <= 0) {
        const remaining = { ...cart };
        delete remaining[item.id];
        return remaining;
      }
      return { ...cart, [item.id]: quantity };
    });
  }

  remove(item: MenuItem): void {
    this.cart.update((cart) => {
      const remaining = { ...cart };
      delete remaining[item.id];
      return remaining;
    });
  }

  placeOrder(): void {
    if (this.placing() || !this.cartCount()) return;
    this.placing.set(true);
    this.clearMessages();
    const items = Object.entries(this.cart()).map(([menuItemId, quantity]) => ({ menuItemId, quantity }));
    this.customer.placeOrder(items, this.supplyStateCode()).subscribe({
      next: () => {
        this.cart.set({});
        this.placing.set(false);
        this.view.set('orders');
        this.notice.set('Your order has been placed. Track its progress below.');
      },
      error: (error: unknown) => {
        this.placing.set(false);
        this.showError(error);
      },
    });
  }

  bookTable(): void {
    if (this.booking() || !this.reservationTableId) return;
    const table = this.customer.availableTables().find((candidate: RestaurantTable) => candidate.id === this.reservationTableId);
    if (!table || table.capacity < Number(this.partySize)) {
      this.showError(new Error('Choose an available table with enough seats for your party.'));
      return;
    }
    this.booking.set(true);
    this.clearMessages();
    this.customer.bookTable({
      date: new Date(this.reservationDate).toISOString(),
      partySize: Number(this.partySize),
      tableId: this.reservationTableId,
      phone: this.reservationPhone.trim(),
      ...(this.bookingNotes.trim() ? { notes: this.bookingNotes.trim() } : {}),
    }).subscribe({
      next: (reservation) => {
        this.booking.set(false);
        this.view.set('reservations');
        this.notice.set(`Table ${reservation.tableName ?? ''} is booked. You can review it in My reservations.`);
      },
      error: (error: unknown) => {
        this.booking.set(false);
        this.showError(error);
      },
    });
  }

  pay(invoiceId: string): void {
    if (this.payingId()) return;
    this.payingId.set(invoiceId);
    this.clearMessages();
    this.customer.pay(invoiceId, this.paymentMethod()).subscribe({
      next: () => {
        this.payingId.set('');
        this.notice.set('Demo payment recorded. No money was transferred.');
      },
      error: (error: unknown) => {
        this.payingId.set('');
        this.showError(error);
      },
    });
  }

  reload(): void {
    this.customer.loadOrders().subscribe({ error: (error: unknown) => this.showError(error) });
  }

  statusLabel(status: string): string {
    return status === 'ready' ? 'Ready to serve' : status.charAt(0).toUpperCase() + status.slice(1);
  }

  private clearMessages(): void {
    this.error.set('');
    this.notice.set('');
  }

  private defaultReservationDate(): string {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    return date.toISOString().slice(0, 16);
  }

  private showError(error: unknown): void {
    this.error.set(apiErrorMessage(error));
  }
}
