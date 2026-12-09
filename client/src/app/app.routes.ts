import { Routes } from '@angular/router';
import { authGuard, homeGuard, roleGuard } from './core/guards/auth.guard';
import { BillingComponent } from './features/billing/billing.component';
import { AnalyticsComponent } from './features/analytics/analytics.component';
import { ForbiddenComponent } from './features/auth/forbidden.component';
import { KdsComponent } from './features/kds/kds.component';
import { LoginComponent } from './features/auth/login.component';
import { SetupComponent } from './features/auth/setup.component';
import { MenuManagementComponent } from './features/menu/menu-management.component';
import { PosComponent } from './features/pos/pos.component';
import { TableGridComponent } from './features/tables/table-grid.component';
import { ReservationsComponent } from './features/reservations/reservations.component';
import { UsersComponent } from './features/users/users.component';
import { CustomerDashboardComponent } from './features/customer/customer-dashboard.component';
import { CustomerRegisterComponent } from './features/customer/customer-register.component';
import { AdminDashboardComponent } from './features/admin/admin-dashboard.component';
import { StaffDashboardComponent } from './features/staff/staff-dashboard.component';
import { AccountComponent } from './features/account/account.component';

export const routes: Routes = [
  { path: 'login', redirectTo: 'staff/login', pathMatch: 'full' },
  { path: 'admin/login', component: LoginComponent, data: { portal: 'admin' } },
  { path: 'staff/login', component: LoginComponent, data: { portal: 'staff' } },
  { path: 'customer/login', component: LoginComponent, data: { portal: 'customer' } },
  { path: 'customer/register', component: CustomerRegisterComponent },
  { path: 'account', component: AccountComponent, canActivate: [authGuard] },
  { path: 'setup', component: SetupComponent },
  { path: 'forbidden', component: ForbiddenComponent },
  { path: 'admin/dashboard', component: AdminDashboardComponent, canActivate: [authGuard, roleGuard(['admin'])] },
  { path: 'staff/dashboard', component: StaffDashboardComponent, canActivate: [authGuard, roleGuard(['manager', 'waiter', 'kitchen', 'cashier'])] },
  { path: 'pos', component: PosComponent, canActivate: [authGuard, roleGuard(['admin', 'manager', 'waiter'])] },
  { path: 'tables', component: TableGridComponent, canActivate: [authGuard, roleGuard(['admin', 'manager', 'waiter'])] },
  { path: 'menu', component: MenuManagementComponent, canActivate: [authGuard, roleGuard(['admin', 'manager'])] },
  { path: 'billing', component: BillingComponent, canActivate: [authGuard, roleGuard(['admin', 'cashier'])] },
  { path: 'reservations', component: ReservationsComponent, canActivate: [authGuard, roleGuard(['admin', 'manager'])] },
  { path: 'analytics', component: AnalyticsComponent, canActivate: [authGuard, roleGuard(['admin', 'manager'])] },
  { path: 'users', component: UsersComponent, canActivate: [authGuard, roleGuard(['admin'])] },
  { path: 'kds', component: KdsComponent, canActivate: [authGuard, roleGuard(['admin', 'manager', 'kitchen'])] },
  { path: 'customer', component: CustomerDashboardComponent, canActivate: [authGuard, roleGuard(['customer'])] },
  { path: '', pathMatch: 'full', component: ForbiddenComponent, canActivate: [homeGuard] },
  { path: '**', redirectTo: '' },
];
