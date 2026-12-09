import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { UpdateBannerComponent } from './shared/update-banner.component';

@Component({
  selector: 'mg-root',
  standalone: true,
  imports: [RouterOutlet, UpdateBannerComponent],
  template: '<router-outlet /><mg-update-banner />',
})
export class AppComponent {}
