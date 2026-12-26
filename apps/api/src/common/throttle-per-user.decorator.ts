import { Throttle } from '@nestjs/throttler';
import type { AuthenticatedRequest } from '../auth/guards/auth.guard';

/**
 * Limits a route to `limit` calls an hour for each signed-in user. Counted
 * per user, not per IP: people at one clinic often share an address. Use it
 * together with `@UseGuards(ThrottlerGuard)`, on routes that need a session.
 */
export const ThrottlePerUser = (limit: number) =>
  Throttle({
    default: {
      limit,
      ttl: 60 * 60_000,
      getTracker: (req) => (req as AuthenticatedRequest).user!.id,
    },
  });
