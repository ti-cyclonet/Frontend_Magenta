import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NoticesComponent } from './shared/notices.component';
import { UpdateBannerComponent } from './shared/update-banner.component';

@Component({
  selector: 'mg-root',
  standalone: true,
  imports: [RouterOutlet, UpdateBannerComponent, NoticesComponent],
  template: '<router-outlet /><mg-update-banner /><mg-notices />',
})
export class AppComponent {}
