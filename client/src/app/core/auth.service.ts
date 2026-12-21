import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../environments/environment';

export interface User {
    id: string;
    name: string;
    email: string;
}

interface AuthResponse {
    token: string;
    user: User;
}

const TOKEN_KEY = 'payparty_token';
const USER_KEY = 'payparty_user';

@Injectable({ providedIn: 'root' })
export class AuthService {
    private http = inject(HttpClient);
    private url = `${environment.apiUrl}/auth`;

    readonly user = signal<User | null>(this.loadUser());
    readonly isLoggedIn = computed(() => this.user() !== null);

    register(name: string, email: string, password: string): Observable<AuthResponse> {
        return this.http
        .post<AuthResponse>(`${this.url}/register`, { name, email, password })
        .pipe(tap((res) => this.saveSession(res)));
    }

    login(email: string, password: string): Observable<AuthResponse> {
        return this.http
        .post<AuthResponse>(`${this.url}/login`, { email, password })
        .pipe(tap((res) => this.saveSession(res)));
    }

    // Public login settings (is Google sign-in turned on?)
    config(): Observable<{ googleClientId: string | null }> {
        return this.http.get<{ googleClientId: string | null }>(`${this.url}/config`);
    }

    // "Sign in with Google": send Google's token, get our own login back
    googleLogin(credential: string): Observable<AuthResponse> {
        return this.http
        .post<AuthResponse>(`${this.url}/google`, { credential })
        .pipe(tap((res) => this.saveSession(res)));
    }

    // Always answers with the same message, whether or not the email has an account
    forgotPassword(email: string): Observable<{ message: string }> {
        return this.http.post<{ message: string }>(`${this.url}/forgot-password`, { email });
    }

    // Sets the new password and logs the user straight in
    resetPassword(token: string, password: string): Observable<AuthResponse> {
        return this.http
        .post<AuthResponse>(`${this.url}/reset-password`, { token, password })
        .pipe(tap((res) => this.saveSession(res)));
    }

    // Settings page: needs the current password. The server sends a fresh token,
    // because changing the password logs out every other device.
    changePassword(currentPassword: string, newPassword: string): Observable<AuthResponse> {
        return this.http
        .post<AuthResponse>(`${environment.apiUrl}/profile/password`, { currentPassword, newPassword })
        .pipe(tap((res) => this.saveSession(res)));
    }

    // After the profile page changes my name, keep the saved copy in step
    updateUser(changes: Partial<User>): void {
        const user = this.user();
        if (!user) return;
        const next = { ...user, ...changes };
        localStorage.setItem(USER_KEY, JSON.stringify(next));
        this.user.set(next);
    }

    logout(): void {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
        this.user.set(null);
    }

    getToken(): string | null {
        return localStorage.getItem(TOKEN_KEY);
    }
    
    private saveSession(res: AuthResponse): void {
        localStorage.setItem(TOKEN_KEY, res.token);
        localStorage.setItem(USER_KEY, JSON.stringify(res.user));
        this.user.set(res.user);
    }

    private loadUser(): User | null {
        const raw = localStorage.getItem(USER_KEY);
        return raw ? JSON.parse(raw) : null;
    }
}

