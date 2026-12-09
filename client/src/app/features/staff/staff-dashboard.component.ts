import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-staff-dashboard',
  standalone: true,
  imports: [RouterLink],
  template: `
    <section class="portal">
      <header class="welcome"><p class="eyebrow">STAFF PORTAL · {{ roleLabel() }}</p><h1>Welcome, {{ auth.user()?.name }}</h1><p>Your home screen shows the tools available for your assigned staff role.</p></header>
      <div class="cards">
        @for (link of links(); track link.path) {
          <a class="card" [routerLink]="link.path"><strong>{{ link.title }}</strong><small>{{ link.description }}</small><b>Open area →</b></a>
        }
      </div>
    </section>
  `,
  styles: [`
    :host{display:block;color:#252923}.portal{max-width:1120px;margin:auto;padding:40px 32px}.welcome{background:#fff;border:1px solid #e8ebe4;border-radius:12px;padding:30px;margin-bottom:18px}.eyebrow{margin:0 0 8px;color:#8b9088;font-size:9px;font-weight:700;letter-spacing:1.5px}.welcome h1{margin:0;font:600 28px Georgia,serif}.welcome p:last-child{font-size:12px;color:#838980;margin:9px 0 0}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px}.card{display:flex;flex-direction:column;min-height:120px;padding:18px;background:#fff;border:1px solid #e8ebe4;border-radius:9px;text-decoration:none;color:inherit}.card strong{font:600 17px Georgia,serif}.card small{margin-top:7px;color:#838980;font-size:10px;line-height:1.5}.card b{margin-top:auto;padding-top:15px;color:#426e4a;font-size:10px}@media(max-width:600px){.portal{padding:24px 14px}.welcome{padding:22px}}
  `],
})
export class StaffDashboardComponent {
  readonly auth = inject(AuthService);
  readonly links = computed(() => {
    switch (this.auth.role()) {
      case 'manager':
        return [
          { path: '/analytics', title: 'Analytics', description: 'Review restaurant performance.' },
          { path: '/menu', title: 'Menu management', description: 'Update menu items and categories.' },
          { path: '/tables', title: 'Tables & reservations', description: 'Manage the floor plan and reservations.' },
          { path: '/pos', title: 'Point of sale', description: 'Create and manage service orders.' },
          { path: '/kds', title: 'Kitchen display', description: 'Track active kitchen tickets.' },
        ];
      case 'waiter':
        return [
          { path: '/pos', title: 'Point of sale', description: 'Create tickets and send orders to the kitchen.' },
          { path: '/tables', title: 'Assigned tables', description: 'Manage your assigned floor tables.' },
        ];
      case 'kitchen':
        return [{ path: '/kds', title: 'Kitchen display', description: 'View tickets and update preparation status.' }];
      case 'cashier':
        return [{ path: '/billing', title: 'Billing', description: 'View orders, process payments and issue invoices.' }];
      default:
        return [];
    }
  });

  roleLabel(): string {
    return this.auth.role() === 'kitchen' ? 'KITCHEN STAFF' : this.auth.role()?.toUpperCase() ?? 'STAFF';
  }
}
