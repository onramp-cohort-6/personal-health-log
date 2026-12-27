import Redis from 'ioredis';

/**
 * Rate limits stay in Redis after a run. Each test file starts without them,
 * so it never fails because of what ran before. Removes only those counts, and
 * only from the tests' own Redis database (see env.ts).
 */
beforeAll(async () => {
  const redis = new Redis(process.env.REDIS_URL);
  for (const kind of ['hits', 'blocked']) {
    const keys = await redis.keys(`{*}:${kind}`);
    if (keys.length) await redis.del(keys);
  }
  await redis.quit();
});
