import type { ReactElement } from 'react';
import { render, type RenderResult } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import {
  AppRouterContext,
  type AppRouterInstance,
} from 'next/dist/shared/lib/app-router-context.shared-runtime';
import {
  PathnameContext,
  PathParamsContext,
  SearchParamsContext,
} from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { SWRConfig } from 'swr';
import { expect, onTestFinished, vi } from 'vitest';
import { Toaster } from '@/components/ui/sonner';
import { CLINIC_HEADER } from '@/lib/api';
import { SWRProvider } from '@/lib/swr-provider';
import { sampleUser } from './fixtures';

/** A request the page sent to the fake API */
export interface ApiRequest {
  method: string;
  path: string;
  query: URLSearchParams;
  clinicId: string | null;
  body: unknown;
}

/**
 * What the fake API answers: a JSON body, a Response such as `apiError()`, or
 * a promise of either. A function gets the request and returns any of these.
 */
type ApiReply = object | ((request: ApiRequest) => unknown);

interface RenderPageOptions {
  /** Replies keyed by method and path without the query: 'GET /patients' */
  api?: Record<string, ApiReply>;
  /** Route params, as `useParams` returns them */
  params?: Record<string, string>;
  pathname?: string;
  /** The part of the address after the question mark: 'token=abc' */
  search?: string;
  /** The part after the #: 'token=abc' */
  hash?: string;
}

interface RenderedPage extends RenderResult {
  /** Types and clicks as a person would */
  user: UserEvent;
  /** Records where the page tried to go */
  router: AppRouterInstance;
  /** Every request so far, oldest first */
  requests: ApiRequest[];
  /** Shows the same page at another address, as the router would */
  visit: (search: string) => void;
}

/** A reply that never comes, to look at a loading state */
export const pending = new Promise<never>(() => undefined);

/** An error reply, in the shape NestJS sends */
export function apiError(status: number, message: string): Response {
  return Response.json({ statusCode: status, message }, { status });
}

/**
 * Renders a page as the app would for a signed-in user. Only `fetch` and the
 * router are fake: the hooks, `lib/api.ts` and SWR are the real ones. A request
 * with no reply in `api` fails the test.
 */
export function renderPage(
  page: ReactElement,
  {
    api = {},
    params = {},
    pathname = '/',
    search,
    hash = '',
  }: RenderPageOptions = {},
): RenderedPage {
  window.location.hash = hash;
  const replies: Record<string, ApiReply> = {
    'GET /auth/me': sampleUser,
    ...api,
  };
  const requests: ApiRequest[] = [];
  const unexpected: string[] = [];

  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const { pathname: path, searchParams: query } = new URL(url);
    const request: ApiRequest = {
      method: init.method ?? 'GET',
      path,
      query,
      clinicId: new Headers(init.headers).get(CLINIC_HEADER),
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    };
    requests.push(request);

    const key = `${request.method} ${path}`;
    const reply = replies[key];
    if (!reply) {
      unexpected.push(key);
      throw new Error(`No fake reply for ${key}`);
    }
    const answer = await (typeof reply === 'function' ? reply(request) : reply);
    // A Response can be read only once, and the page may ask again
    return answer instanceof Response ? answer.clone() : Response.json(answer);
  });

  onTestFinished(() => {
    expect(unexpected, 'requests with no fake reply').toEqual([]);
  });

  const router: AppRouterInstance = {
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    bfcacheId: '_b_0_', // the value outside any layout
  };

  const at = (query?: string) => (
    <AppRouterContext value={router}>
      <PathnameContext value={pathname}>
        <PathParamsContext value={params}>
          <SearchParamsContext value={new URLSearchParams(query)}>
            <SWRProvider>
              {/* An empty cache, so no test sees another test's data */}
              <SWRConfig value={{ provider: () => new Map() }}>
                {page}
                <Toaster />
              </SWRConfig>
            </SWRProvider>
          </SearchParamsContext>
        </PathParamsContext>
      </PathnameContext>
    </AppRouterContext>
  );
  const view = render(at(search));

  return {
    ...view,
    user: userEvent.setup(),
    router,
    requests,
    visit: (query) => view.rerender(at(query)),
  };
}
