// Rule registry: curated CMP selector rules, bundled into the extension.
// Adding a CMP = drop a JSON file in src/rules/ and list it here. No network, ever.

import complianz from '../rules/complianz.json';
import cookiebot from '../rules/cookiebot.json';
import cookieyes from '../rules/cookieyes.json';
import onetrust from '../rules/onetrust.json';
import quantcast from '../rules/quantcast.json';
import trustarc from '../rules/trustarc.json';
import usercentrics from '../rules/usercentrics.json';
import type { CmpRule } from './types';

const RULES: CmpRule[] = [
  onetrust,
  cookiebot,
  cookieyes,
  quantcast,
  trustarc,
  usercentrics,
  complianz,
];

export function getRules(): CmpRule[] {
  return RULES;
}
