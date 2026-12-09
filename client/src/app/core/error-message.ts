import { HttpErrorResponse } from "@angular/common/http";

export function errorMessage(err: HttpErrorResponse): string {
    if (err.status === 0) {
        return 'Cannot reach the server. Check your connection and try again.';
    }
    return err.error?.details?.join(' ') || err.error?.error || 'Something went wrong. Please try again.';
}