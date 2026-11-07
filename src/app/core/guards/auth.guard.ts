import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { UserRole } from '../models';

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  if (auth.isAuthenticated()) return true;
  return inject(Router).createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};

export const homeGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  if (!auth.isAuthenticated()) return inject(Router).createUrlTree(['/login']);
  const destination = auth.role() === 'admin' ? '/admin/dashboard'
    : auth.role() === 'cashier' ? '/billing'
    : auth.role() === 'kitchen' ? '/kds'
      : auth.role() === 'customer' ? '/customer'
        : '/staff/dashboard';
  return inject(Router).parseUrl(destination);
};

export const roleGuard = (roles: UserRole[]): CanActivateFn => () => {
  const auth = inject(AuthService);
  if (!auth.isAuthenticated()) return inject(Router).createUrlTree(['/login']);
  return auth.hasAnyRole(roles) ? true : inject(Router).createUrlTree(['/forbidden']);
};
