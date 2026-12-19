import { describe, expect, it } from 'vitest';
import { getEffectiveAction, isDomainInScope } from '../../src/shared/scope';
import type { Settings, SiteOverride } from '../../src/shared/types';

const base: Settings = {
  enabled: true,
  defaultAction: 'reject',
  scope: 'all',
  allowlist: [],
  denylist: [],
};

describe('isDomainInScope', () => {
  it('allows everything in default mode', () => {
    expect(isDomainInScope('example.com', base)).toBe(true);
  });

  it('restricts to allowlist when scope is allowlist', () => {
    const s: Settings = { ...base, scope: 'allowlist', allowlist: ['news.example.com'] };
    expect(isDomainInScope('news.example.com', s)).toBe(true);
    expect(isDomainInScope('other.com', s)).toBe(false);
  });

  it('excludes denylisted domains', () => {
    const s: Settings = { ...base, scope: 'denylist', denylist: ['bank.example.com'] };
    expect(isDomainInScope('bank.example.com', s)).toBe(false);
    expect(isDomainInScope('other.com', s)).toBe(true);
  });

  it('matches subdomains of a listed domain but not lookalikes', () => {
    const s: Settings = { ...base, scope: 'allowlist', allowlist: ['example.com'] };
    expect(isDomainInScope('sub.example.com', s)).toBe(true);
    expect(isDomainInScope('example.com', s)).toBe(true);
    expect(isDomainInScope('example.com.evil.net', s)).toBe(false);
  });
});

describe('getEffectiveAction', () => {
  const override: SiteOverride = { domain: 'example.com', action: 'accept-necessary' };

  it('returns the default action when no override exists', () => {
    expect(getEffectiveAction('other.com', base, [])).toBe('reject');
  });

  it('prefers the per-domain override', () => {
    expect(getEffectiveAction('example.com', base, [override])).toBe('accept-necessary');
  });

  it('respects a "none" override (do nothing on that domain)', () => {
    const off: SiteOverride = { domain: 'x.com', action: 'none' };
    expect(getEffectiveAction('x.com', base, [off])).toBe('none');
  });
});
