import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { apiErrorMessage } from '../../core/services/api-error';

@Component({
  selector: 'app-setup',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <main class="setup-page">
      <section class="setup-card">
        <p class="eyebrow">SECURE ACCOUNT PROVISIONING</p>
        <h1>Set up administrator</h1>
        <p class="intro">Enter the one-time setup key configured on the backend, then create the first administrator account.</p>
        <form (ngSubmit)="submit()">
          <label for="setup-key">One-time setup key</label>
          <input id="setup-key" name="setupKey" type="password" autocomplete="off" required [(ngModel)]="setupKey">
          <label for="name">Full name</label>
          <input id="name" name="name" autocomplete="name" required minlength="2" maxlength="80" [(ngModel)]="name">
          <label for="email">Email</label>
          <input id="email" name="email" type="email" autocomplete="username" required [(ngModel)]="email">
          <label for="password">Password</label>
          <input id="password" name="password" type="password" autocomplete="new-password" required minlength="12" maxlength="128" [(ngModel)]="password">
          @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
          <button type="submit" [disabled]="busy()">{{ busy() ? 'Creating account…' : 'Create administrator' }}</button>
        </form>
        <a routerLink="/admin/login">Return to admin sign in</a>
      </section>
    </main>
  `,
  styles: [`
    :host{display:block}.setup-page{min-height:calc(100vh - 60px);display:grid;place-items:center;padding:24px;background:#f6f7f3}.setup-card{width:min(420px,100%);box-sizing:border-box;padding:34px;background:#fff;border:1px solid #e8ebe4;border-radius:12px;box-shadow:0 12px 40px #26351d0a}.eyebrow{font-size:9px;letter-spacing:1.5px;color:#8b9088;font-weight:700;margin:0 0 8px}.setup-card h1{font:600 27px Georgia,serif;margin:0}.intro{font-size:12px;line-height:1.6;color:#848a81;margin:8px 0 24px}.setup-card label{display:block;font-size:10px;font-weight:700;color:#5d645b;margin:14px 0 6px}.setup-card input{box-sizing:border-box;width:100%;padding:11px;border:1px solid #e4e8e1;border-radius:6px;outline:none;font-size:12px}.setup-card input:focus{border-color:#7c9a7d}.setup-card form button{width:100%;margin-top:21px;padding:12px 14px;border:0;border-radius:6px;background:#426e4a;color:#fff;font-size:11px;font-weight:700;cursor:pointer}.setup-card form button:disabled{opacity:.6}.setup-card>a{display:block;margin-top:17px;text-align:center;color:#648168;font-size:10px;text-decoration:none}.setup-card>a:hover{text-decoration:underline}.error{font-size:11px;color:#a5463e;background:#fff0ee;padding:9px;border-radius:5px}
  `],
})
export class SetupComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  setupKey = '';
  name = '';
  email = '';
  password = '';
  readonly busy = signal(false);
  readonly error = signal('');

  submit(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.auth.setupInitialAdmin(this.setupKey, this.name, this.email.trim(), this.password).subscribe({
      next: ({ data }) => {
        this.auth.acceptLogin(data);
        void this.router.navigateByUrl('/admin/dashboard');
      },
      error: (error: unknown) => {
        this.error.set(error instanceof HttpErrorResponse && error.status === 409
          ? 'Administrator setup is already complete. Sign in through the admin portal.'
          : apiErrorMessage(error));
        this.busy.set(false);
      },
    });
  }
}
