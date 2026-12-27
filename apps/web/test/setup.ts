import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear(); // the last clinic used is kept there
});

// Browser features that our UI components call and jsdom lacks. They do
// nothing, because jsdom has no layout to measure or scroll.
class ResizeObserverStub implements ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
window.ResizeObserver = ResizeObserverStub;
window.matchMedia = (query) =>
  Object.assign(new EventTarget(), {
    matches: false,
    media: query,
  }) as MediaQueryList;
Element.prototype.scrollIntoView = () => {};
