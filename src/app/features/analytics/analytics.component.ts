import { CurrencyPipe, PercentPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { AnalyticsService } from '../../core/services/analytics.service';
import { apiErrorMessage } from '../../core/services/api-error';

@Component({
  selector: 'app-analytics',
  standalone: true,
  imports: [CurrencyPipe, PercentPipe],
  templateUrl: './analytics.component.html',
  styleUrl: './analytics.component.css',
})
export class AnalyticsComponent implements OnInit {
  readonly analytics = inject(AnalyticsService);
  readonly error = signal('');

  ngOnInit(): void {
    this.analytics.load().subscribe({ error: (error: unknown) => this.error.set(apiErrorMessage(error)) });
  }

  refresh(): void {
    this.error.set('');
    this.analytics.load().subscribe({ error: (error: unknown) => this.error.set(apiErrorMessage(error)) });
  }

  barWidth(quantity: number): number {
    const top = this.analytics.summary().topSellingItems[0]?.quantity ?? 0;
    return top ? quantity / top * 100 : 0;
  }
}
