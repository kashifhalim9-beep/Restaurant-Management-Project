import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { apiErrorMessage } from '../../core/services/api-error';

@Component({
  selector: 'app-customer-register',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <main class="register-page">
      <section class="register-card">
        <p class="eyebrow">CUSTOMER PORTAL · CREATE ACCOUNT</p>
        <h1>Join us</h1>
        <p class="intro">Create an account to book a table, order online, and track your activity.</p>
        <form (ngSubmit)="submit()">
          <label for="name">Full name</label>
          <input id="name" name="name" autocomplete="name" required minlength="2" maxlength="80" [(ngModel)]="name">
          <label for="email">Email</label>
          <input id="email" name="email" type="email" autocomplete="email" required [(ngModel)]="email">
          <label for="password">Password</label>
          <input id="password" name="password" type="password" autocomplete="new-password" required minlength="8" maxlength="128" [(ngModel)]="password">
          @if (password.length > 0 && password.length < 8) { <p class="field-error" role="alert">Password must be at least 8 characters.</p> }
          <label for="confirm-password">Confirm password</label>
          <input id="confirm-password" name="confirmPassword" type="password" autocomplete="new-password" required minlength="8" maxlength="128" [(ngModel)]="confirmPassword">
          @if (confirmPassword.length > 0 && password !== confirmPassword) { <p class="field-error" role="alert">Passwords do not match.</p> }
          @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
          <button type="submit" [disabled]="busy()">{{ busy() ? 'Creating account…' : 'Create customer account' }}</button>
        </form>
        <a routerLink="/customer/login">Already registered? Sign in</a>
      </section>
    </main>
  `,
  styles: [`
    :host{display:block}.register-page{min-height:calc(100vh - 60px);display:grid;place-items:center;padding:24px;background:#f6f7f3}.register-card{width:min(420px,100%);box-sizing:border-box;padding:34px;background:#fff;border:1px solid #e8ebe4;border-radius:12px;box-shadow:0 12px 40px #26351d0a}.eyebrow{font-size:9px;letter-spacing:1.5px;color:#8b9088;font-weight:700;margin:0 0 8px}.register-card h1{font:600 27px Georgia,serif;margin:0}.intro{font-size:12px;line-height:1.6;color:#848a81;margin:8px 0 24px}.register-card label{display:block;font-size:10px;font-weight:700;color:#5d645b;margin:14px 0 6px}.register-card input{box-sizing:border-box;width:100%;padding:11px;border:1px solid #e4e8e1;border-radius:6px;outline:none;font-size:12px}.register-card input:focus{border-color:#7c9a7d}.register-card form button{width:100%;margin-top:21px;padding:12px 14px;border:0;border-radius:6px;background:#426e4a;color:#fff;font-size:11px;font-weight:700;cursor:pointer}.register-card form button:disabled{opacity:.6}.register-card>a{display:block;margin-top:17px;text-align:center;color:#648168;font-size:10px;text-decoration:none}.register-card>a:hover{text-decoration:underline}.error{font-size:11px;color:#a5463e;background:#fff0ee;padding:9px;border-radius:5px}.field-error{font-size:10px;color:#a5463e;margin:5px 0 0}
  `],
})
export class CustomerRegisterComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  name = '';
  email = '';
  password = '';
  confirmPassword = '';
  readonly busy = signal(false);
  readonly error = signal('');

  submit(): void {
    if (this.busy()) return;
    if (typeof this.password !== 'string' || this.password.length < 8) {
      this.error.set('Password must be at least 8 characters.');
      return;
    }
    if (this.password !== this.confirmPassword) {
      this.error.set('Passwords do not match.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.auth.registerCustomer({
      name: this.name.trim(),
      email: this.email.trim(),
      password: this.password,
    }).subscribe({
      next: ({ data }) => {
        this.auth.acceptLogin(data);
        void this.router.navigate(['/customer'], { queryParams: { registered: '1' } });
      },
      error: (error: unknown) => {
        this.error.set(apiErrorMessage(error));
        this.busy.set(false);
      },
    });
  }
}
