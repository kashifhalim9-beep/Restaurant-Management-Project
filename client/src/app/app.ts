import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './core/services/auth.service';

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  readonly auth = inject(AuthService);

  accountType(): string {
    return this.auth.role() === 'customer' ? 'CUSTOMER'
      : this.auth.role() === 'admin' ? 'ADMIN' : 'STAFF';
  }

  homePath(): string {
    return this.auth.role() === 'customer' ? '/customer'
      : this.auth.role() === 'admin' ? '/admin/dashboard' : '/staff/dashboard';
  }

  roleLabel(): string {
    const role = this.auth.role();
    return role === 'kitchen' ? 'STAFF · KITCHEN'
      : role === 'customer' ? 'CUSTOMER'
        : role === 'admin' ? 'ADMIN' : `STAFF · ${role?.toUpperCase() ?? ''}`;
  }
}
