import { CurrencyPipe, DatePipe, registerLocaleData } from '@angular/common';
import localeEnIn from '@angular/common/locales/en-IN';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';

registerLocaleData(localeEnIn);

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideRouter(routes)],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render the application shell', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.app-frame')).toBeTruthy();
    expect(compiled.querySelector('.app-footer')?.textContent).toContain('Spice Junction Restaurant');
  });

  it('formats rupees and dates for India', () => {
    const currency = new CurrencyPipe('en-IN');
    const date = new DatePipe('en-IN');
    expect(currency.transform(125000, 'INR', 'symbol', '1.2-2')).toBe('₹1,25,000.00');
    expect(date.transform('2026-03-31T12:00:00Z', 'dd/MM/yyyy, h:mm a', 'Asia/Kolkata')).toBe('31/03/2026, 5:30 pm');
  });
});
