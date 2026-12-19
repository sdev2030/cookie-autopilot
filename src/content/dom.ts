// Tiny DOM utilities shared by content-script modules.

/** Styles-based visibility check (works in browsers and jsdom; no layout engine needed). */
export function isVisible(el: Element): boolean {
  const view = el.ownerDocument?.defaultView;
  if (!view) return false;
  for (let node: Element | null = el; node; node = node.parentElement) {
    const style = view.getComputedStyle(node);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
  }
  return true;
}

export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));
