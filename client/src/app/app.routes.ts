import { Routes } from '@angular/router';
import { Login } from './pages/login/login';
import { Register } from './pages/register/register';
import { Parties } from './pages/parties/parties';
import { PartyEditor } from './pages/party-editor/party-editor';
import { PartyDetail } from './pages/party-detail/party-detail';
import { ReceiptEditor } from './pages/receipt-editor/receipt-editor';
import { Join } from './pages/join/join';
import { ForgotPassword } from './pages/forgot-password/forgot-password';
import { ResetPassword } from './pages/reset-password/reset-password';
import { authGuard } from './core/auth.guard';

export const routes: Routes = [
  { path: 'login', component: Login },
  { path: 'register', component: Register },
  { path: 'forgot-password', component: ForgotPassword },
  { path: 'reset-password', component: ResetPassword },
  { path: 'join/:code', component: Join, canActivate: [authGuard] },
  { path: 'parties', component: Parties, canActivate: [authGuard] },
  { path: 'parties/new', component: PartyEditor, canActivate: [authGuard] },
  { path: 'parties/:id', component: PartyDetail, canActivate: [authGuard] },
  { path: 'parties/:id/edit', component: PartyEditor, canActivate: [authGuard] },
  { path: 'parties/:id/receipts/new', component: ReceiptEditor, canActivate: [authGuard] },
  { path: 'parties/:id/receipts/:receiptId/edit', component: ReceiptEditor, canActivate: [authGuard] },
  { path: '', redirectTo: 'parties', pathMatch: 'full' },
  { path: '**', redirectTo: 'parties' },
];
