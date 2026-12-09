import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { User, UserRole } from '../../core/models';
import { apiErrorMessage } from '../../core/services/api-error';
import { NewUser, UserService } from '../../core/services/user.service';

@Component({
  selector: 'app-users',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './users.component.html',
  styleUrl: './users.component.css',
})
export class UsersComponent implements OnInit {
  readonly service = inject(UserService);
  readonly editing = signal<User | null>(null);
  readonly dialogOpen = signal(false);
  readonly error = signal('');
  form: NewUser = this.emptyForm();
  readonly roles: UserRole[] = ['admin', 'manager', 'waiter', 'kitchen', 'cashier', 'customer'];

  ngOnInit(): void {
    this.service.load().subscribe({ error: (error: unknown) => this.showError(error) });
  }

  open(user?: User): void {
    this.editing.set(user ?? null);
    this.form = user ? { name: user.name, email: user.email, role: user.role, active: user.active, password: '' } : this.emptyForm();
    this.dialogOpen.set(true);
  }

  save(): void {
    const user = this.editing();
    const value = { ...this.form };
    if (user && !value.password) delete (value as Partial<NewUser>).password;
    const request = user ? this.service.update(user.id, value) : this.service.create(value);
    request.subscribe({
      next: () => { this.dialogOpen.set(false); this.error.set(''); },
      error: (error: unknown) => this.showError(error),
    });
  }

  toggle(user: User): void {
    if (!user.active) {
      this.open(user);
      this.form.active = true;
      return;
    }
    this.service.update(user.id, { active: !user.active }).subscribe({ error: (error: unknown) => this.showError(error) });
  }

  remove(user: User): void {
    if (!window.confirm(`Permanently delete staff account for ${user.name}?`)) return;
    this.service.delete(user.id).subscribe({ error: (error: unknown) => this.showError(error) });
  }

  roleLabel(role: UserRole): string {
    return role === 'kitchen' ? 'Kitchen staff' : role.charAt(0).toUpperCase() + role.slice(1);
  }

  canAssignRole(role: UserRole): boolean {
    return this.editing() !== null || !['admin', 'customer'].includes(role);
  }

  private emptyForm(): NewUser {
    return { name: '', email: '', role: 'waiter', active: true, password: '' };
  }

  private showError(error: unknown): void {
    this.error.set(apiErrorMessage(error));
  }
}
