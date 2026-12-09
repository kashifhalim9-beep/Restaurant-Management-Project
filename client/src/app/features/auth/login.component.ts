import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { UserRole } from '../../core/models';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <main class="login-page">
      <div class="login-layout">
        <section class="welcome-panel" aria-label="Spice Junction Restaurant introduction">
          <div class="welcome-shade"></div>
          <div class="welcome-content">
            <div class="welcome-brand">
              <span class="brand-mark">S</span>
              <span><strong>Spice Junction</strong><small>RESTAURANT</small></span>
            </div>
            <div class="welcome-copy">
              <span class="welcome-kicker">GOOD FOOD. THOUGHTFUL SERVICE.</span>
              <h2>A warm welcome,<br>every time.</h2>
              <p>Bring people together around the table. We’ll take care of the details.</p>
            </div>
            <span class="welcome-location">PUNE · INDIA</span>
          </div>
        </section>

        <section class="form-panel">
          <div class="login-form-card">
            <span class="form-kicker">{{ portal.toUpperCase() }} PORTAL</span>
            <h1>Welcome back</h1>
            <p class="intro">{{ portal === 'customer' ? 'Sign in to place orders and track your purchases.' : 'Sign in to continue to your restaurant workspace.' }}</p>
            <form (ngSubmit)="submit()">
              @if (portal === 'staff') {
                <label for="role">Staff role</label>
                <select id="role" name="role" required [ngModel]="role()" (ngModelChange)="role.set($event)">
                  <option value="manager">Manager</option>
                  <option value="waiter">Waiter</option>
                  <option value="kitchen">Kitchen Staff</option>
                  <option value="cashier">Cashier</option>
                </select>
              }
              <label for="email">{{ portal === 'customer' ? 'Email address' : 'Work email address' }}</label>
              <input id="email" name="email" type="email" autocomplete="username" placeholder="you@example.com" required [ngModel]="email()" (ngModelChange)="email.set($event)">
              <label for="password">Password</label>
              <div class="password-field">
                <input id="password" name="password" [type]="passwordVisible() ? 'text' : 'password'" autocomplete="current-password" placeholder="Enter your password" required [ngModel]="password()" (ngModelChange)="password.set($event)">
                <button class="password-toggle" type="button" [attr.aria-label]="passwordVisible() ? 'Hide password' : 'Show password'" [attr.aria-pressed]="passwordVisible()" (click)="passwordVisible.update(value => !value)">
                  {{ passwordVisible() ? 'Hide' : 'Show' }}
                </button>
              </div>
              @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
              <button class="login-submit" type="submit" [disabled]="busy()">{{ busy() ? 'Signing in…' : 'Sign in' }} <span aria-hidden="true">→</span></button>
            </form>
            @if (portal === 'customer') { <a class="setup-link" routerLink="/customer/register">Create a customer account</a> }
            @if (portal === 'admin') { <a class="setup-link" routerLink="/setup">Set up the initial administrator</a> }
            <div class="portal-links">
              @if (portal !== 'customer') { <a routerLink="/customer/login">Customer portal</a> }
              @if (portal !== 'staff') { <a routerLink="/staff/login">Staff portal</a> }
              @if (portal !== 'admin') { <a routerLink="/admin/login">Admin portal</a> }
            </div>
          </div>
        </section>
      </div>
    </main>
  `,
  styles: [`
    :host{display:block}.login-page{min-height:calc(100vh - 60px);padding:24px;background:#f5f6f4;display:grid;place-items:center}.login-layout{width:min(1160px,100%);min-height:min(700px,calc(100vh - 108px));display:grid;grid-template-columns:1.05fr .95fr;overflow:hidden;border:1px solid #e2e6e2;border-radius:16px;background:#fff;box-shadow:0 18px 55px rgb(37 45 42 / 12%)}.welcome-panel{position:relative;min-height:620px;overflow:hidden;background:#252d2a url('/assets/spice-junction-login.jpg') center 48%/cover no-repeat;color:#fff}.welcome-shade{position:absolute;inset:0;background:linear-gradient(180deg,rgb(20 30 25 / 38%) 0%,rgb(20 30 25 / 48%) 42%,rgb(20 30 25 / 82%) 100%)}.welcome-content{position:relative;z-index:1;min-height:inherit;height:100%;display:flex;flex-direction:column;justify-content:space-between;padding:42px 44px}.welcome-brand{display:inline-flex;align-items:center;gap:12px;width:max-content;color:#fff}.brand-mark{display:grid;place-items:center;width:42px;height:42px;border:1px solid rgb(255 255 255 / 45%);border-radius:11px;background:#34745a;color:#fff;font:italic 600 23px Georgia,serif}.welcome-brand strong{display:block;font:600 17px Georgia,serif;letter-spacing:.1px}.welcome-brand small{display:block;margin-top:4px;color:#e3e9e5;font-size:9px;font-weight:700;letter-spacing:2px}.welcome-copy{max-width:430px;margin:80px 0}.welcome-kicker,.form-kicker{display:block;color:#f0b879;font-size:10px;font-weight:700;letter-spacing:1.8px}.welcome-copy h2{margin:17px 0 12px;color:#fff;font:500 clamp(36px,4vw,54px)/1.08 Georgia,serif;letter-spacing:-.7px}.welcome-copy p{max-width:350px;margin:0;color:#f1f3f1;font-size:15px;line-height:1.7}.welcome-location{color:#e1e8e3;font-size:9px;font-weight:700;letter-spacing:2px}.form-panel{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:54px clamp(28px,6vw,78px) 25px;background:#fff}.login-form-card{width:min(390px,100%)}.form-kicker{color:#34745a;font-size:9px;letter-spacing:1.55px}.login-form-card h1{margin:12px 0 7px;color:#252d2a;font:600 31px/1.2 Inter,'Segoe UI',Arial,sans-serif;letter-spacing:-.8px}.intro{margin:0 0 28px;color:#727a75;font-size:13px;line-height:1.6}.login-form-card form label{display:block;margin:16px 0 7px;color:#303632;font-size:11px;font-weight:650}.login-form-card input,.login-form-card select{box-sizing:border-box;width:100%;height:46px;padding:0 13px;border:1px solid #dfe4e0;border-radius:8px;outline:none;background:#fff;color:#303632;font:13px Inter,'Segoe UI',Arial,sans-serif;transition:border-color 150ms ease,box-shadow 150ms ease}.login-form-card input::placeholder{color:#9aa19c}.login-form-card input:focus,.login-form-card select:focus{border-color:#34745a;box-shadow:0 0 0 3px rgb(52 116 90 / 12%)}.password-field{position:relative}.password-field input{padding-right:65px}.password-toggle{position:absolute;top:50%;right:9px;transform:translateY(-50%);border:0;border-radius:5px;background:transparent;padding:7px;color:#34745a;font-size:11px;font-weight:700;cursor:pointer}.password-toggle:hover{background:#edf4ef}.login-submit{display:flex;align-items:center;justify-content:space-between;width:100%;min-height:48px;margin-top:24px;padding:0 16px;border:0;border-radius:8px;background:#34745a;color:#fff;font-size:13px;font-weight:700;cursor:pointer;transition:background-color 150ms ease,transform 150ms ease}.login-submit:hover:not(:disabled){transform:translateY(-1px);background:#2b624c}.login-submit:disabled{opacity:.65;cursor:wait}.login-submit span{color:#f0b879;font-size:18px}.setup-link{display:block;margin-top:18px;text-align:center;color:#34745a;font-size:11px;font-weight:600;text-decoration:none}.setup-link:hover,.portal-links a:hover{text-decoration:underline}.portal-links{display:flex;justify-content:center;flex-wrap:wrap;gap:17px;margin-top:21px;padding-top:18px;border-top:1px solid #edf0ed}.portal-links a{color:#69736d;font-size:10px;text-decoration:none}.error{margin:14px 0 0;padding:10px 12px;border:1px solid #f0d1cd;border-radius:7px;background:#fff3f1;color:#a34237;font-size:12px;line-height:1.5}@media(max-width:820px){.login-page{padding:18px}.login-layout{grid-template-columns:.9fr 1.1fr;min-height:620px}.welcome-content{padding:32px}.form-panel{padding-right:34px;padding-left:34px}}@media(max-width:640px){.login-page{min-height:calc(100vh - 48px);padding:12px;align-items:start}.login-layout{width:min(480px,100%);min-height:0;margin:auto;grid-template-columns:1fr;border-radius:13px}.welcome-panel{min-height:230px;background-position:center 45%}.welcome-content{min-height:230px;padding:22px 24px}.brand-mark{width:36px;height:36px;font-size:20px}.welcome-brand strong{font-size:15px}.welcome-copy{margin:28px 0 18px}.welcome-kicker{font-size:8px}.welcome-copy h2{margin:8px 0;font-size:31px}.welcome-copy p{max-width:320px;font-size:12px;line-height:1.5}.welcome-location{font-size:8px}.form-panel{padding:31px 25px 19px}.login-form-card h1{font-size:27px}.intro{margin-bottom:20px}.login-form-card form label{margin-top:14px}}@media(prefers-reduced-motion:reduce){.login-submit,.login-form-card input,.login-form-card select{transition:none}}
  `],
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly portal: 'admin' | 'staff' | 'customer' = this.route.snapshot.data['portal'] === 'admin'
    ? 'admin' : this.route.snapshot.data['portal'] === 'customer' ? 'customer' : 'staff';
  readonly email = signal('');
  readonly password = signal('');
  readonly role = signal<UserRole>(this.portal === 'admin' ? 'admin' : this.portal === 'customer' ? 'customer' : 'manager');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly passwordVisible = signal(false);

  submit(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.auth.login(this.email().trim(), this.password(), this.role()).subscribe({
      next: ({ data }) => {
        this.auth.acceptLogin(data);
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
        const roleHome = data.user.role === 'admin' ? '/admin/dashboard'
          : data.user.role === 'customer' ? '/customer' : '/staff/dashboard';
        void this.router.navigateByUrl(returnUrl?.startsWith('/') ? returnUrl : roleHome);
      },
      error: (error: unknown) => {
        this.error.set(apiErrorMessage(error));
        this.busy.set(false);
      },
    });
  }
}
