import Redis from 'ioredis';
import './env';

/**
 * Forgets who asked for a sign-in link in the last minute and how often a
 * limited route was used, so the browser tests can run twice in a row. Touches
 * only the tests' own Redis database.
 */
export default async function setup() {
  const redis = new Redis(process.env.REDIS_URL);
  for (const pattern of ['link-cooldown:*', '{*}:hits', '{*}:blocked']) {
    const keys = await redis.keys(pattern);
    if (keys.length) await redis.del(keys);
  }
  await redis.quit();
}
