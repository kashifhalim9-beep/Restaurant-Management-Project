import { CurrencyPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RestaurantTable, TableStatus } from '../../core/models';
import { AuthService } from '../../core/services/auth.service';
import { OrderService } from '../../core/services/order.service';
import { TableService } from '../../core/services/table.service';
import { apiErrorMessage } from '../../core/services/api-error';

@Component({
  selector: 'app-table-grid',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './table-grid.component.html',
  styleUrl: './table-grid.component.css',
})
export class TableGridComponent implements OnInit {
  readonly tables = inject(TableService);
  readonly orders = inject(OrderService);
  readonly auth = inject(AuthService);
  readonly selected = signal<RestaurantTable | null>(null);
  readonly editMode = signal(false);
  readonly partyName = signal('');
  readonly capacity = signal(4);
  readonly newTableName = signal('');
  editForm = { name: '', capacity: 2, section: '', assignedTo: '' };
  readonly error = signal('');

  ngOnInit(): void {
    this.tables.load().subscribe({ error: (error: unknown) => this.showError(error) });
    this.orders.load().subscribe({ error: (error: unknown) => this.showError(error) });
  }

  statusLabel(status: TableStatus): string {
    return status.charAt(0).toUpperCase() + status.slice(1);
  }

  assign(): void {
    const table = this.selected();
    if (!table || !this.partyName().trim()) return;
    const order = this.orders.activeOrders().find((item) => item.tableId === table.id);
    this.tables.update(table.id, { status: order ? 'occupied' : 'reserved' }).subscribe({
      next: () => { this.selected.set(null); this.partyName.set(''); },
      error: (error: unknown) => this.showError(error),
    });
  }

  edit(table: RestaurantTable): void {
    this.selected.set(table);
    this.editMode.set(true);
    this.editForm = { name: table.name, capacity: table.capacity, section: table.section, assignedTo: table.assignedTo ?? '' };
  }

  saveEdit(): void {
    const table = this.selected();
    if (!table || !this.editForm.name.trim() || this.editForm.capacity < 1) return;
    this.tables.update(table.id, { ...this.editForm, assignedTo: this.editForm.assignedTo.trim() }).subscribe({
      next: () => { this.selected.set(null); this.editMode.set(false); },
      error: (error: unknown) => this.showError(error),
    });
  }

  addTable(): void {
    const name = this.newTableName().trim();
    if (!name || this.capacity() < 1) return;
    this.tables.create({ name, capacity: this.capacity(), status: 'available', section: 'Main room' }).subscribe({
      next: () => this.newTableName.set(''),
      error: (error: unknown) => this.showError(error),
    });
  }

  remove(table: RestaurantTable): void {
    if (!window.confirm(`Delete table ${table.name}?`)) return;
    this.tables.delete(table.id).subscribe({ error: (error: unknown) => this.showError(error) });
  }

  private showError(error: unknown): void {
    this.error.set(apiErrorMessage(error));
  }
}
