import process from 'node:process';

const isDevelopment = process.env.NODE_ENV === 'development';

// The API is on another origin, and the only one the pages may talk to
const apiOrigin = process.env.NEXT_PUBLIC_API_URL
  ? new URL(process.env.NEXT_PUBLIC_API_URL).origin
  : '';

/**
 * What a page may load and where it may send data. Scripts and styles inside
 * the page stay allowed, because Next.js writes its own there: refusing them
 * needs a new code in every page, so no page could be prepared in advance.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  // React needs eval for its error messages in development only
  `script-src 'self' 'unsafe-inline'${isDevelopment ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  `connect-src 'self' ${apiOrigin}`.trim(),
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const securityHeaders = {
  'Content-Security-Policy': contentSecurityPolicy,
  // Sign-in links have their token in the address: never pass it on
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  // For browsers that do not know frame-ancestors
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  // Browsers ignore this on http, so it does nothing on localhost
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
};

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  transpilePackages: ['@repo/time'],
  async headers() {
    const headers = Object.entries(securityHeaders).map(([key, value]) => ({
      key,
      value,
    }));
    return [{ source: '/:path*', headers }];
  },
};

export default nextConfig;
