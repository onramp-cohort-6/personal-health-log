import { expect, it } from 'vitest';
import nextConfig from '../next.config.js';

it('sends the security headers with every page', async () => {
  const [rule] = await nextConfig.headers!();
  expect(rule!.source).toBe('/:path*');

  const sent = new Map(rule!.headers.map(({ key, value }) => [key, value]));
  const policy = sent.get('Content-Security-Policy');
  // Only this site and the API, and never inside another site's page
  expect(policy).toContain("default-src 'self'");
  expect(policy).toContain("connect-src 'self' http://api.test;");
  expect(policy).toContain("frame-ancestors 'none'");
  expect(policy).not.toContain('unsafe-eval');
  expect(sent.get('Referrer-Policy')).toBe('no-referrer');
});
