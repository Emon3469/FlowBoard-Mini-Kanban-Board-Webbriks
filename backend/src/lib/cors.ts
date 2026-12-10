// Shared CORS origin check for Express and Socket.IO.
//
// CORS_ORIGIN is a comma-separated allowlist. Entries may contain `*` as a
// wildcard (e.g. `https://my-app-*.vercel.app`), because Vercel serves one
// project under many hostnames: the production alias plus a unique hashed URL
// per deployment. Allowing only one of those makes every other URL fail in the
// browser with "Failed to fetch".
//
// The FlowBoard Vercel project's hostnames are always allowed, so a redeploy
// never breaks the frontend even if CORS_ORIGIN still names an old deploy URL.
const BUILT_IN_ORIGINS = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'https://flow-board-mini-kanban-board-webbriks.vercel.app',
  'https://flow-board-mini-kanban-board-webbriks-*.vercel.app',
  // The production alias Vercel assigned is shorter than the project name.
  'https://flow-board-mini-kanban-board-webbri.vercel.app',
  'https://flow-board-mini-kanban-board-webbri-*.vercel.app',
];

function toMatcher(pattern: string): (origin: string) => boolean {
  if (!pattern.includes('*')) return (origin) => origin === pattern;
  const escaped = pattern
    .split('*')
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    // A wildcard matches one hostname label fragment: no dots or slashes.
    .join('[a-z0-9-]+');
  const regex = new RegExp(`^${escaped}$`, 'i');
  return (origin) => regex.test(origin);
}

const patterns = [
  ...BUILT_IN_ORIGINS,
  ...(process.env.CORS_ORIGIN ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean),
];
const matchers = patterns.map(toMatcher);

export function isAllowedOrigin(origin: string | undefined): boolean {
  // No Origin header: curl, health checks, server-to-server, same-origin.
  if (!origin) return true;
  return matchers.some((match) => match(origin));
}

export function corsOriginCallback(
  origin: string | undefined,
  callback: (err: Error | null, allow?: boolean) => void,
) {
  callback(null, isAllowedOrigin(origin));
}
