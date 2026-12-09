import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-forbidden',
  standalone: true,
  imports: [RouterLink],
  template: `<main class="forbidden"><p class="eyebrow">ACCESS RESTRICTED</p><h1>This area is for another role.</h1><p>Your account does not have permission to view this page.</p><a routerLink="/pos">Return to service</a></main>`,
  styles: [`.forbidden{min-height:60vh;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:24px}.eyebrow{font-size:9px;letter-spacing:1.5px;color:#8b9088;font-weight:700}.forbidden h1{font:600 25px Georgia,serif}.forbidden p:not(.eyebrow){font-size:12px;color:#81877e}.forbidden a{margin-top:12px;background:#426e4a;color:#fff;text-decoration:none;padding:10px 14px;border-radius:5px;font-size:10px}`],
})
export class ForbiddenComponent {}
