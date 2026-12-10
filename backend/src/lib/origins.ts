// Browser origins allowed to call the API with credentials (REST and Socket.IO).
//
// CORS_ORIGIN is a comma-separated list. An entry may contain `*` as a wildcard
// for one or more hostname characters, so a single entry can cover every Vercel
// deployment of this project, for example:
//
//   CORS_ORIGIN=https://flowboard.vercel.app,https://flow-board-*.vercel.app
//
// Vercel gives each deployment its own URL (…-agrxnd8gh.vercel.app). Without a
// wildcard, any visitor on a URL that isn't listed is blocked by the browser,
// and the frontend reports it as "Cannot reach the FlowBoard API".

function toMatcher(entry: string): (origin: string) => boolean {
  if (!entry.includes('*')) return (origin) => origin === entry;
  // Escape regex metacharacters, then let `*` match hostname characters only
  // (letters, digits, hyphens), so it can never span a dot or a slash.
  const pattern = entry
    .split('*')
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('[a-z0-9-]+');
  const regex = new RegExp(`^${pattern}$`, 'i');
  return (origin) => regex.test(origin);
}

const entries = (process.env.CORS_ORIGIN ?? 'http://localhost:3000,http://127.0.0.1:3000')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const matchers = entries.map(toMatcher);

/** True when a request with this Origin header may call the API. No Origin (curl, health checks) is allowed. */
export function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return true;
  return matchers.some((matches) => matches(origin));
}

/** Callback form shared by the `cors` middleware and Socket.IO. */
export function corsOrigin(origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) {
  callback(null, isAllowedOrigin(origin));
}

export const configuredOrigins = entries;
