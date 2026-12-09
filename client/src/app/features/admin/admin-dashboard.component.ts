import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [RouterLink],
  template: `
    <section class="portal">
      <header class="welcome"><p class="eyebrow">ADMIN PORTAL</p><h1>Restaurant overview</h1><p>Manage staff access and oversee every area of restaurant operations.</p></header>
      <div class="cards">
        @for (link of links; track link.path) {
          <a class="card" [routerLink]="link.path"><span>{{ link.label }}</span><strong>{{ link.title }}</strong><small>{{ link.description }}</small><b>Open area →</b></a>
        }
      </div>
    </section>
  `,
  styles: [`
    :host{display:block;color:#252923}.portal{max-width:1120px;margin:auto;padding:40px 32px}.welcome{background:#fff;border:1px solid #e8ebe4;border-radius:12px;padding:30px;margin-bottom:18px}.eyebrow{margin:0 0 8px;color:#8b9088;font-size:9px;font-weight:700;letter-spacing:1.5px}.welcome h1{margin:0;font:600 28px Georgia,serif}.welcome p:last-child{font-size:12px;color:#838980;margin:9px 0 0}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px}.card{display:flex;flex-direction:column;min-height:145px;padding:18px;background:#fff;border:1px solid #e8ebe4;border-radius:9px;text-decoration:none;color:inherit}.card span{color:#8b9188;text-transform:uppercase;font-size:8px;letter-spacing:1px}.card strong{margin-top:9px;font:600 17px Georgia,serif}.card small{margin-top:7px;color:#838980;font-size:10px;line-height:1.5}.card b{margin-top:auto;padding-top:15px;color:#426e4a;font-size:10px}@media(max-width:600px){.portal{padding:24px 14px}.welcome{padding:22px}}
  `],
})
export class AdminDashboardComponent {
  readonly links = [
    { path: '/analytics', label: 'Performance', title: 'Analytics', description: 'Revenue, orders, occupancy and top-selling items.' },
    { path: '/users', label: 'Access control', title: 'Staff accounts', description: 'Create staff accounts and assign operational roles.' },
    { path: '/menu', label: 'Catalog', title: 'Menu management', description: 'Maintain menu items, categories, availability and pricing.' },
    { path: '/tables', label: 'Floor operations', title: 'Table management', description: 'Manage tables, occupancy and waiter assignments.' },
    { path: '/reservations', label: 'Guest services', title: 'Reservations', description: 'Create and manage guest reservations.' },
    { path: '/pos', label: 'Service', title: 'Point of sale', description: 'Open and manage restaurant service tickets.' },
    { path: '/billing', label: 'Finance', title: 'Billing', description: 'Invoices, payment records and printable receipts.' },
  ];
}
