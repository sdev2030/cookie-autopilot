export type ConsentAction = 'reject' | 'accept-necessary' | 'accept-all' | 'none';
export type DetectorKind = 'api' | 'selector' | 'heuristic';
export type Outcome = 'handled' | 'unhandled' | 'failed';
export type ScopeMode = 'all' | 'allowlist' | 'denylist';
export type CmpApi = 'onetrust' | 'cookiebot';

/** Curated selector rule for one consent management platform (data, bundled in the extension). */
export interface CmpRule {
  id: string;
  api?: CmpApi;
  banner?: string;
  rejectButton?: string;
  continueWithout?: string;
  acceptNecessary?: string;
  acceptAllButton?: string;
  prefsButton?: string;
  saveButton?: string;
  categoryCheckbox?: string;
}

/** A consent UI element the pipeline may act on. */
export interface ConsentCandidate {
  detector: DetectorKind;
  ruleId: string | null;
  container: Element;
  /** Direct button to click for the requested action, if any. */
  button: Element | null;
  /** Preferences flow (open prefs, uncheck non-essential, save), if no direct button. */
  flow: ConsentFlow | null;
  confidence: number;
}

export interface ConsentFlow {
  prefsButton: Element;
  saveButton: Element | null;
  checkboxes: Element[];
}

export interface Settings {
  enabled: boolean;
  defaultAction: ConsentAction;
  scope: ScopeMode;
  allowlist: string[];
  denylist: string[];
}

export interface SiteOverride {
  domain: string;
  action: ConsentAction;
}

export interface LogEntry {
  domain: string;
  ruleId: string | null;
  detector: DetectorKind | null;
  action: ConsentAction;
  outcome: Outcome;
  ts: number;
}
