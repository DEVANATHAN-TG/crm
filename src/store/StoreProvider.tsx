'use client';

import React from 'react';
import { Provider } from 'react-redux';
import { makeStore } from './index';

// Module-level store avoids calling Redux createStore() (Math.random) during React render
// under Next.js 16 cacheComponents prerendering.
const appStore = makeStore();

export function StoreProvider({ children }: { children: React.ReactNode }) {
  return <Provider store={appStore}>{children}</Provider>;
}
