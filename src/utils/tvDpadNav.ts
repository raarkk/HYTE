// 4-Way TV D-Pad Spatial Navigation Engine

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
  '[data-tv-focusable="true"]',
].join(', ');

function isElementVisible(el: HTMLElement): boolean {
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 4 && rect.height > 4;
}

function getFocusableElements(): HTMLElement[] {
  const nodes = Array.from(document.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return nodes.filter((el) => isElementVisible(el));
}

function findNextDpadElement(
  current: HTMLElement | null,
  direction: 'up' | 'down' | 'left' | 'right'
): HTMLElement | null {
  const candidates = getFocusableElements();
  if (candidates.length === 0) return null;
  if (!current || !candidates.includes(current)) {
    return candidates[0];
  }

  const curRect = current.getBoundingClientRect();
  const cx = curRect.left + curRect.width / 2;
  const cy = curRect.top + curRect.height / 2;

  let bestEl: HTMLElement | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const el of candidates) {
    if (el === current) continue;
    const rect = el.getBoundingClientRect();
    const tx = rect.left + rect.width / 2;
    const ty = rect.top + rect.height / 2;
    const dx = tx - cx;
    const dy = ty - cy;

    let isInDirection = false;
    let primaryDist = 0;
    let crossDist = 0;

    if (direction === 'right' && dx > 8) {
      isInDirection = true;
      primaryDist = dx;
      crossDist = Math.abs(dy);
    } else if (direction === 'left' && dx < -8) {
      isInDirection = true;
      primaryDist = -dx;
      crossDist = Math.abs(dy);
    } else if (direction === 'down' && dy > 8) {
      isInDirection = true;
      primaryDist = dy;
      crossDist = Math.abs(dx);
    } else if (direction === 'up' && dy < -8) {
      isInDirection = true;
      primaryDist = -dy;
      crossDist = Math.abs(dx);
    }

    if (!isInDirection) continue;

    // Prioritize items aligned on the orthogonal axis first
    const score = primaryDist + crossDist * 2.4;
    if (score < bestScore) {
      bestScore = score;
      bestEl = el;
    }
  }

  return bestEl;
}

export function installTvDpadNavigation(onBackPress?: () => void): () => void {
  const handleKeyDown = (e: KeyboardEvent) => {
    const active = document.activeElement as HTMLElement | null;
    const tag = active?.tagName?.toLowerCase();
    const isTypingInput =
      tag === 'input' || tag === 'textarea' || active?.isContentEditable === true;

    if (isTypingInput) {
      const inputType = (active as HTMLInputElement).type;
      if (inputType === 'range') {
        // Allow arrow left/right for volume/seek sliders
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          const next = findNextDpadElement(active, e.key === 'ArrowUp' ? 'up' : 'down');
          if (next) {
            next.focus({ preventScroll: false });
            next.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
          }
        }
        return;
      }

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const next = findNextDpadElement(active, e.key === 'ArrowDown' ? 'down' : 'up');
        if (next) {
          next.focus({ preventScroll: false });
          next.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
        }
      } else if (e.key === 'Escape') {
        active?.blur();
        onBackPress?.();
      }
      return;
    }

    if (
      e.key === 'ArrowUp' ||
      e.key === 'ArrowDown' ||
      e.key === 'ArrowLeft' ||
      e.key === 'ArrowRight'
    ) {
      const dir = e.key.replace('Arrow', '').toLowerCase() as 'up' | 'down' | 'left' | 'right';
      const next = findNextDpadElement(active, dir);
      if (next) {
        e.preventDefault();
        next.focus({ preventScroll: false });
        next.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
      }
      return;
    }

    if (e.key === 'Escape' || e.key === 'Backspace') {
      e.preventDefault();
      onBackPress?.();
    }
  };

  window.addEventListener('keydown', handleKeyDown);
  return () => window.removeEventListener('keydown', handleKeyDown);
}
