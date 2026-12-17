// Munder-Difflin route decision (S10). Pure data and types only: no React,
// no JSX, so it runs under node --test like registry.ts (O01) and is the one
// place the desktop consults to decide which app id may render which view.
//
// S10: the munder app has exactly one allowed rendering, the honest unresolved
// view. No agent, avatar, status, task, or token metric exists in the model,
// so no fabricated surface has a route and no other app id maps here.

export type AppViewKind = 'honest';

const HONEST_VIEW_ROUTES: Readonly<Record<string, AppViewKind>> = {
  munder: 'honest',
};

export function appViewRoute(appId: string): AppViewKind | null {
  return HONEST_VIEW_ROUTES[appId] ?? null;
}