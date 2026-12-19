import { Component, inject } from '@angular/core';
import { NavigationStart, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from './core/auth.service';
import { UpdateCheck } from './core/update-check';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected auth = inject(AuthService);
  protected updates = inject(UpdateCheck);
  private router = inject(Router);

  constructor() {
    this.updates.start();
    // If a new version is out, load it on the next page change (nothing is lost then)
    this.router.events
      .pipe(filter((e): e is NavigationStart => e instanceof NavigationStart))
      .subscribe((e) => {
        if (this.updates.available()) location.assign(e.url);
      });
  }

  initial(): string {
    return (this.auth.user()?.name ?? '?').trim().charAt(0).toUpperCase();
  }

  reload(): void {
    location.reload();
  }
}
