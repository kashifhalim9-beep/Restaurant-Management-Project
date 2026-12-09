import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/services/auth.service';
import { apiErrorMessage } from '../../core/services/api-error';

@Component({
  selector: 'app-account',
  standalone: true,
  imports: [FormsModule],
  template: `
    <section class="account-page">
      <header class="welcome">
        <p class="eyebrow">{{ accountLabel() }} · ACCOUNT SETTINGS</p>
        <h1>My account</h1>
        <p>Update your profile email or change your password.</p>
      </header>
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      @if (success()) { <p class="success" role="status">{{ success() }}</p> }
      <section class="panel">
        <form (ngSubmit)="save()">
          <label for="name">Name</label>
          <input id="name" name="name" required minlength="2" maxlength="80" [(ngModel)]="name">
          <label for="email">Email address</label>
          <input id="email" name="email" type="email" autocomplete="email" required [(ngModel)]="email">
          <div class="divider"><strong>Change password</strong><small>Leave password fields blank to keep your current password.</small></div>
          <label for="current-password">Current password</label>
          <input id="current-password" name="currentPassword" type="password" autocomplete="current-password" [(ngModel)]="currentPassword">
          <label for="new-password">New password</label>
          <input id="new-password" name="newPassword" type="password" autocomplete="new-password" minlength="12" maxlength="128" [(ngModel)]="newPassword">
          @if (newPassword && newPassword.length < 12) { <p class="field-error" role="alert">New password must be at least 12 characters.</p> }
          <label for="confirm-password">Confirm new password</label>
          <input id="confirm-password" name="confirmPassword" type="password" autocomplete="new-password" [(ngModel)]="confirmPassword">
          @if (confirmPassword && newPassword !== confirmPassword) { <p class="field-error" role="alert">New passwords do not match.</p> }
          @if (newPassword && !currentPassword) { <p class="field-error" role="alert">Enter your current password to change your password.</p> }
          <button type="submit" [disabled]="busy()">{{ busy() ? 'Saving…' : 'Save account changes' }}</button>
        </form>
      </section>
    </section>
  `,
  styles: [`
    :host{display:block;color:#252923}.account-page{max-width:760px;margin:auto;padding:38px 28px}.welcome{background:#fff;border:1px solid #e8ebe4;border-radius:12px;padding:27px;margin-bottom:16px}.eyebrow{margin:0 0 8px;color:#8b9088;font-size:9px;font-weight:700;letter-spacing:1.5px}.welcome h1{margin:0;font:600 27px Georgia,serif}.welcome p:last-child{margin:8px 0 0;color:#838980;font-size:12px}.panel{padding:22px;background:#fff;border:1px solid #e8ebe4;border-radius:9px}.panel label{display:block;margin:14px 0 6px;color:#5d645b;font-size:10px;font-weight:700}.panel input{box-sizing:border-box;width:100%;padding:10px;border:1px solid #e3e7e0;border-radius:5px;font:12px Arial,sans-serif}.panel input:focus{outline:1px solid #7c9a7d}.divider{display:flex;flex-direction:column;gap:4px;padding-top:20px;margin-top:18px;border-top:1px solid #eceee9}.divider strong{font:600 15px Georgia,serif}.divider small{color:#858c82;font-size:10px}.panel form>button{margin-top:22px;padding:11px 15px;border:0;border-radius:6px;background:#426e4a;color:#fff;font-size:11px;font-weight:700;cursor:pointer}.panel form>button:disabled{opacity:.6}.error,.success{padding:10px;border-radius:6px;font-size:11px}.error{background:#fff0ee;color:#a5463e}.success{background:#edf5ed;color:#547a55}.field-error{margin:5px 0;color:#a5463e;font-size:10px}@media(max-width:600px){.account-page{padding:22px 14px}.welcome{padding:21px}}
  `],
})
export class AccountComponent implements OnInit {
  private readonly auth = inject(AuthService);
  name = '';
  email = '';
  currentPassword = '';
  newPassword = '';
  confirmPassword = '';
  readonly busy = signal(false);
  readonly error = signal('');
  readonly success = signal('');

  ngOnInit(): void {
    this.name = this.auth.user()?.name ?? '';
    this.email = this.auth.user()?.email ?? '';
  }

  accountLabel(): string {
    const role = this.auth.role();
    return role === 'admin' ? 'ADMIN'
      : role === 'customer' ? 'CUSTOMER'
        : `STAFF · ${role?.toUpperCase() ?? ''}`;
  }

  save(): void {
    if (this.busy()) return;
    if (this.newPassword && this.newPassword.length < 12) {
      this.error.set('New password must be at least 12 characters.');
      return;
    }
    if (this.newPassword && !this.currentPassword) {
      this.error.set('Enter your current password to change your password.');
      return;
    }
    if (this.newPassword !== this.confirmPassword) {
      this.error.set('New passwords do not match.');
      return;
    }

    const currentUser = this.auth.user();
    if (!currentUser) return;
    const changes: { name: string; email: string; currentPassword?: string; newPassword?: string } = {
      name: this.name.trim(),
      email: this.email.trim(),
    };
    if (this.newPassword) {
      changes.currentPassword = this.currentPassword;
      changes.newPassword = this.newPassword;
    }

    this.busy.set(true);
    this.error.set('');
    this.success.set('');
    this.auth.updateAccount(changes).subscribe({
      next: ({ data, message }) => {
        this.auth.acceptLogin(data);
        this.name = data.user.name;
        this.email = data.user.email;
        this.currentPassword = '';
        this.newPassword = '';
        this.confirmPassword = '';
        this.success.set(message);
        this.busy.set(false);
      },
      error: (error: unknown) => {
        this.error.set(apiErrorMessage(error));
        this.busy.set(false);
      },
    });
  }
}
