import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from './auth.service';
import { API_URL } from './api.constants';

describe('AuthService customer registration', () => {
  let service: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends only name, email and a string password to the registration endpoint', () => {
    const requestBody = {
      name: 'Guest Customer',
      email: 'guest@example.com',
      password: 'Guest123',
    };

    service.registerCustomer(requestBody).subscribe();

    const request = http.expectOne(`${API_URL}/auth/register-customer`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(requestBody);
    expect(typeof request.request.body.password).toBe('string');
    expect('confirmPassword' in request.request.body).toBe(false);
    request.flush({ data: { token: 'test-token', user: { id: 'guest-1' } }, message: 'Customer account created successfully.' });
  });

  it('sends account profile and password changes to the authenticated account endpoint', () => {
    const changes = {
      name: 'Updated Customer',
      email: 'updated@example.com',
      currentPassword: 'CurrentPassword123',
      newPassword: 'NewPassword123',
    };

    service.updateAccount(changes).subscribe();

    const request = http.expectOne(`${API_URL}/auth/me`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual(changes);
    request.flush({
      data: { token: 'renewed-token', user: { id: 'customer-1', role: 'customer' } },
      message: 'Account updated successfully.',
    });
  });
});
