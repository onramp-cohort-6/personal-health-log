import { toast } from 'sonner';
import { ApiError } from '@/lib/api';

/** Shows why an action failed. The API's messages are written for the user. */
export function toastError(error: unknown): void {
  toast.error(
    error instanceof ApiError
      ? error.message
      : 'Something went wrong. Please try again.',
  );
}
