import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { BillingService } from './billing.service';
import { API_URL } from './api.constants';

describe('BillingService', () => {
  let service: BillingService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(BillingService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads invoices and payments from the billing API', () => {
    let completed = false;
    service.load().subscribe(() => { completed = true; });

    const invoicesRequest = http.expectOne(`${API_URL}/invoices`);
    const paymentsRequest = http.expectOne(`${API_URL}/payments`);
    invoicesRequest.flush({ data: [{ id: 'invoice-1' }] });
    paymentsRequest.flush({ data: [{ id: 'payment-1' }] });

    expect(completed).toBe(true);
    expect(service.invoices()).toEqual([{ id: 'invoice-1' }]);
    expect(service.payments()).toEqual([{ id: 'payment-1' }]);
  });

  it('surfaces API connection errors instead of showing an empty billing page', () => {
    let error: unknown;
    service.load().subscribe({ error: (caught: unknown) => { error = caught; } });

    const invoicesRequest = http.expectOne(`${API_URL}/invoices`);
    http.expectOne(`${API_URL}/payments`);
    invoicesRequest.error(new ProgressEvent('error'));

    expect(error).toBeTruthy();
  });
});
