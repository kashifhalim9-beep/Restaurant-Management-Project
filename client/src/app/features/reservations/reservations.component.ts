import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Reservation, RestaurantTable } from '../../core/models';
import { apiErrorMessage } from '../../core/services/api-error';
import { ReservationService } from '../../core/services/reservation.service';
import { TableService } from '../../core/services/table.service';

type ReservationForm = Omit<Reservation, 'id'> & { tableId: string };

@Component({
  selector: 'app-reservations',
  standalone: true,
  imports: [DatePipe, FormsModule],
  templateUrl: './reservations.component.html',
  styleUrl: './reservations.component.css',
})
export class ReservationsComponent implements OnInit {
  readonly service = inject(ReservationService);
  readonly tableService = inject(TableService);
  readonly editing = signal<Reservation | null>(null);
  readonly dialogOpen = signal(false);
  readonly error = signal('');
  form: ReservationForm = this.emptyForm();

  ngOnInit(): void {
    this.service.load().subscribe({ error: (error: unknown) => this.showError(error) });
    this.tableService.load().subscribe({ error: (error: unknown) => this.showError(error) });
  }

  open(reservation?: Reservation): void {
    this.editing.set(reservation ?? null);
    this.form = reservation ? {
      guestName: reservation.guestName, phone: reservation.phone, date: reservation.date.slice(0, 16),
      partySize: reservation.partySize, tableId: reservation.tableId ?? '', status: reservation.status,
      notes: reservation.notes ?? '',
    } : this.emptyForm();
    this.dialogOpen.set(true);
  }

  save(): void {
    const form = { ...this.form, date: new Date(this.form.date).toISOString(), tableId: this.form.tableId || undefined };
    const current = this.editing();
    const request = current ? this.service.update(current.id, form) : this.service.create(form);
    request.subscribe({
      next: () => { this.dialogOpen.set(false); this.error.set(''); },
      error: (error: unknown) => this.showError(error),
    });
  }

  updateStatus(reservation: Reservation, status: Reservation['status']): void {
    this.service.update(reservation.id, { status }).subscribe({ error: (error: unknown) => this.showError(error) });
  }

  remove(reservation: Reservation): void {
    if (!window.confirm(`Delete reservation for ${reservation.guestName}?`)) return;
    this.service.delete(reservation.id).subscribe({ error: (error: unknown) => this.showError(error) });
  }

  tableName(id?: string): string {
    if (!id) return 'Unassigned';
    return this.tableService.tables().find((table: RestaurantTable) => table.id === id)?.name ?? 'Unassigned';
  }

  private emptyForm(): ReservationForm {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    return { guestName: '', phone: '', date: now.toISOString().slice(0, 16), partySize: 2, tableId: '', status: 'confirmed' as const, notes: '' };
  }

  private showError(error: unknown): void {
    this.error.set(apiErrorMessage(error));
  }
}
