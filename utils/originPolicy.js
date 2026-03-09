const DEFAULT_LOCAL_DEV_ORIGINS = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

function normalizeOrigin(origin) {
  if (!origin) return '';
  const raw = String(origin).trim();
  if (!raw) return '';
  try {
    const { protocol, host } = new URL(raw);
    return `${protocol}//${host}`;
  } catch (_) {
    return raw.replace(/\/$/, '');
  }
}

function normalizeOriginList(values) {
  const list = Array.isArray(values) ? values : [values];
  return list
    .flat()
    .map(normalizeOrigin)
    .filter(Boolean);
}

function buildDefaultAllowedOrigins({
  frontendUrl,
  extraOrigins = [],
  includeLocalDev = false,
  localDevOrigins = DEFAULT_LOCAL_DEV_ORIGINS,
} = {}) {
  const baseOrigins = normalizeOriginList([frontendUrl, ...extraOrigins]);
  const localOrigins = includeLocalDev ? normalizeOriginList(localDevOrigins) : [];
  return Array.from(new Set([...baseOrigins, ...localOrigins]));
}

function createOriginPolicy({
  envValue,
  fallbackOrigins = [],
  allowAllByDefault = false,
} = {}) {
  const raw = String(envValue || '').trim();
  const tokens = raw
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

  const hasWildcard = tokens.includes('*');
  if (hasWildcard || (allowAllByDefault && tokens.length === 0)) {
    return { allowAll: true, origins: new Set() };
  }

  const explicitOrigins = normalizeOriginList(tokens.filter((value) => value !== '*'));
  const fallbackList = normalizeOriginList(fallbackOrigins);
  const sources = explicitOrigins.length > 0 ? explicitOrigins : fallbackList;
  return { allowAll: false, origins: new Set(sources) };
}

function isOriginAllowed(origin, policy, { allowMissingOrigin = false } = {}) {
  if (!origin) return allowMissingOrigin;
  if (policy.allowAll) return true;
  const normalized = normalizeOrigin(origin);
  return normalized ? policy.origins.has(normalized) : false;
}

/**
 * Build a ready-to-use origin checker for a service.
 * Returns a function `isOriginAllowed(origin) → boolean`.
 *
 * @param {object} opts
 * @param {string} opts.frontendUrl — primary frontend URL
 * @param {string[]} [opts.extraOrigins] — additional origins to allow
 * @param {string[]} [opts.extraLocalDevOrigins] — extra dev origins (e.g. port 2500)
 * @param {boolean} [opts.allowAllByDefault] — true to allow all when no env is set
 * @returns {function(string): boolean}
 */
function buildServiceOriginChecker({
  frontendUrl,
  extraOrigins = [],
  extraLocalDevOrigins = [],
  allowAllByDefault = false,
} = {}) {
  const localDevOrigins = DEFAULT_LOCAL_DEV_ORIGINS.concat(extraLocalDevOrigins);
  const origins = buildDefaultAllowedOrigins({
    frontendUrl,
    extraOrigins,
    includeLocalDev: process.env.NODE_ENV !== 'production',
    localDevOrigins,
  });
  const policy = createOriginPolicy({
    envValue: process.env.ALLOWED_ORIGINS,
    fallbackOrigins: origins,
    allowAllByDefault,
  });
  const checker = (origin) => isOriginAllowed(origin, policy);
  checker.policy = policy;
  return checker;
}

module.exports = {
  DEFAULT_LOCAL_DEV_ORIGINS,
  buildDefaultAllowedOrigins,
  createOriginPolicy,
  isOriginAllowed,
  buildServiceOriginChecker,
};
