import { Routes } from '@angular/router';
import { Login } from './pages/login/login';
import { Register } from './pages/register/register';
import { Parties } from './pages/parties/parties';
import { authGuard } from './core/auth.guard';

export const routes: Routes = [
  { path: 'login', component: Login },
  { path: 'register', component: Register },
  { path: 'parties', component: Parties, canActivate: [authGuard] },
  { path: '', redirectTo: 'parties', pathMatch: 'full' },
  { path: '**', redirectTo: 'parties' },
];