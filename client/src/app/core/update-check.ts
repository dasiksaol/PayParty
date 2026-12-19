import { Injectable, signal } from '@angular/core';

// Finds the hashed app file name (e.g. "main-AB12CD34.js") that each build gets.
// A new deploy = a new name, so comparing names tells us the code changed.
export function bundleName(text: string): string | null {
  return text.match(/main-[A-Za-z0-9]+\.js/)?.[0] ?? null;
}

const EVERY_MS = 5 * 60 * 1000; // check every 5 minutes, and whenever the tab comes back

@Injectable({ providedIn: 'root' })
export class UpdateCheck {
  readonly available = signal(false); // a newer version was deployed
  private current: string | null = null;

  start(): void {
    const loaded = Array.from(document.scripts).find((s) => bundleName(s.src));
    this.current = loaded ? bundleName(loaded.src) : null;
    if (!this.current) return; // "ng serve" has no hashed names, so nothing to compare

    setInterval(() => this.check(), EVERY_MS);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.check();
    });
  }

  async check(): Promise<void> {
    if (!this.current || this.available()) return;
    try {
      // Ask the server for the latest index.html, skipping every cache
      const res = await fetch(`/index.html?v=${Date.now()}`, { cache: 'no-store' });
      const latest = bundleName(await res.text());
      if (latest && latest !== this.current) this.available.set(true);
    } catch {
      // offline or server asleep: try again next time
    }
  }
}
