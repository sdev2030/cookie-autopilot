// Scope + per-domain action resolution. Pure functions, no DOM, no storage.

import type { ConsentAction, Settings, SiteOverride } from './types';

/** True when the domain is covered by the current scope mode. */
export function isDomainInScope(domain: string, settings: Settings): boolean {
  if (settings.scope === 'all') return true;
  const list = settings.scope === 'allowlist' ? settings.allowlist : settings.denylist;
  const covered = list.some((entry) => domain === entry || domain.endsWith(`.${entry}`));
  return settings.scope === 'allowlist' ? covered : !covered;
}

/** Per-domain override wins over the global default action. */
export function getEffectiveAction(
  domain: string,
  settings: Settings,
  overrides: SiteOverride[],
): ConsentAction {
  const match = overrides.find((o) => o.domain === domain);
  return match ? match.action : settings.defaultAction;
}
