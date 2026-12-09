import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ApiResponse, User, UserRole } from '../models';
import { API_URL } from './api.constants';

interface LoginResponse {
  token: string;
  user: User;
}

interface CustomerRegistrationRequest {
  name: string;
  email: string;
  password: string;
}

interface CustomerRegistrationResponse extends ApiResponse<LoginResponse> {
  message?: string;
}

export interface AccountUpdate {
  name?: string;
  email?: string;
  currentPassword?: string;
  newPassword?: string;
}

interface AccountUpdateResponse extends ApiResponse<LoginResponse> {
  message: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly currentUser = signal<User | null>(this.readSession());
  readonly user = this.currentUser.asReadonly();
  readonly isAuthenticated = computed(() => this.currentUser() !== null);
  readonly role = computed(() => this.currentUser()?.role ?? null);

  token(): string | null {
    return sessionStorage.getItem('rms-token');
  }

  login(email: string, password: string, role: UserRole) {
    return this.http.post<ApiResponse<LoginResponse>>(`${API_URL}/auth/login`, { email, password, role });
  }

  registerCustomer({ name, email, password }: CustomerRegistrationRequest) {
    return this.http.post<CustomerRegistrationResponse>(`${API_URL}/auth/register-customer`, {
      name,
      email,
      password,
    });
  }

  updateAccount(changes: AccountUpdate) {
    return this.http.patch<AccountUpdateResponse>(`${API_URL}/auth/me`, changes);
  }

  setupInitialAdmin(setupKey: string, name: string, email: string, password: string) {
    return this.http.post<ApiResponse<LoginResponse>>(`${API_URL}/auth/setup`, { setupKey, name, email, password });
  }

  acceptLogin(result: LoginResponse): void {
    sessionStorage.setItem('rms-token', result.token);
    sessionStorage.setItem('rms-user', JSON.stringify(result.user));
    this.currentUser.set(result.user);
  }

  logout(): void {
    sessionStorage.removeItem('rms-token');
    sessionStorage.removeItem('rms-user');
    this.currentUser.set(null);
    void this.router.navigateByUrl('/login');
  }

  hasAnyRole(roles: UserRole[]): boolean {
    const role = this.currentUser()?.role;
    return role !== undefined && roles.includes(role);
  }

  private readSession(): User | null {
    try {
      const raw = sessionStorage.getItem('rms-user');
      return raw ? JSON.parse(raw) as User : null;
    } catch (error) {
      console.error('Unable to restore the saved user session.', error);
      sessionStorage.removeItem('rms-user');
      return null;
    }
  }
}
