// Phrase tables and thresholds for the heuristic detector.
// Data only — matching logic lives in src/content/detectors/heuristic.ts.

/** Words that mark a dialog as consent-related (context gating). */
export const CONSENT_KEYWORDS = [
  'cookie',
  'cookies',
  'consent',
  'gdpr',
  'ccpa',
  'privacy',
  'tracker',
  'tracking',
  'cmp',
] as const;

/** Phrases indicating a minimal-consent / rejection action (longest match wins). */
export const REJECT_PHRASES = [
  'reject all',
  'reject non-essential',
  'reject optional',
  'reject all cookies',
  'deny all',
  'decline all',
  'decline',
  'only necessary',
  'necessary only',
  'continue without accepting',
  'continue without authorising',
  'dismiss all',
  'do not accept',
  // es
  'rechazar todas',
  'rechazar todo',
  'continuar sin aceptar',
  'solo necesario',
  // de
  'alle ablehnen',
  'nur notwendige',
  // fr
  'tout refuser',
  'refuser',
  'continuer sans accepter',
  // pt
  'rejeitar todas',
  'continuar sem aceitar',
  // it
  'rifiuta tutte',
  'continua senza accettare',
  // nl
  'weiger alles',
  'doorgaan zonder te accepteren',
] as const;

/** Phrases indicating "accept only necessary/essential" (checked before REJECT_PHRASES). */
export const NECESSARY_PHRASES = [
  'accept only necessary',
  'accept necessary only',
  'accept only essential',
  'essential cookies only',
  'only essential cookies',
  'accept essential cookies',
  'accept selection',
  'save my choices',
] as const;

/** Phrases indicating blanket acceptance — never auto-clicked by the heuristic layer. */
export const ACCEPT_ALL_PHRASES = [
  'accept all',
  'allow all',
  'agree',
  'i agree',
  'accept',
  'got it',
  'continue',
  'understood',
  // locales
  'accepter tout',
  'alle akzeptieren',
  'aceptar todas',
  'aceitar tudo',
  'accetta tutte',
] as const;

/** Confidence below this and the pipeline does nothing (reports instead of guessing). */
export const MIN_CONFIDENCE = 0.6;

/** Max ancestor levels walked when checking consent context for a candidate button. */
export const MAX_CONTEXT_DEPTH = 10;
