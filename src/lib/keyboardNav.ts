/**
 * Reusable Enter-key keyboard navigation for the Shridevi Agency dashboard.
 *
 * Behavior:
 * - Pressing ENTER inside any text, number, date, or dropdown field moves focus
 *   to the next field in top-to-bottom, left-to-right visual order.
 * - Pressing ENTER on the last field triggers the enclosing form/section's
 *   primary Submit / Save / Add button without refreshing the page.
 * - For <select> dropdowns, if the dropdown was opened to highlight an option,
 *   ENTER allows the browser to select the highlighted option first and then
 *   advances focus to the next field.
 * - Preserves native TAB / Shift+TAB navigation, textarea newlines, and button clicks.
 */

export type NavigableField = HTMLInputElement | HTMLSelectElement;

const IGNORED_INPUT_TYPES = new Set([
  'hidden',
  'submit',
  'button',
  'reset',
  'file',
  'image',
  'checkbox',
  'radio',
]);

const SELECTABLE_TEXT_TYPES = new Set([
  'text',
  'number',
  'search',
  'tel',
  'url',
  'email',
  'password',
]);

const ROW_TOLERANCE_PX = 8;

export function isNavigableField(el: Element | null): el is NavigableField {
  if (!el) return false;
  if (el.getAttribute('data-enter-ignore') === 'true') return false;
  if (el.closest('[data-enter-ignore="true"]')) return false;

  if (el instanceof HTMLInputElement) {
    const type = (el.type || 'text').toLowerCase();
    if (IGNORED_INPUT_TYPES.has(type)) return false;
    if (el.disabled || el.readOnly) return false;
  } else if (el instanceof HTMLSelectElement) {
    if (el.disabled) return false;
  } else {
    return false;
  }

  if (el.tabIndex < 0) return false;

  const rect = el.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return false;

  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;

  return true;
}

export function resolveNavigationScope(el: NavigableField): HTMLElement | null {
  const form = el.closest('form');
  if (form instanceof HTMLElement) return form;

  const customScope = el.closest('[data-enter-scope]');
  if (customScope instanceof HTMLElement) return customScope;

  const main = el.closest('main');
  if (main instanceof HTMLElement) return main;

  return document.body;
}

export function getOrderedNavigableFields(scope: HTMLElement): NavigableField[] {
  const isFormScope = scope instanceof HTMLFormElement;
  const raw = Array.from(scope.querySelectorAll('input, select'));
  const eligible: { el: NavigableField; top: number; left: number; domIdx: number }[] = [];

  raw.forEach((node, domIdx) => {
    if (!isNavigableField(node)) return;
    // When navigating a non-form scope (e.g. main), skip fields inside nested forms
    // or nested data-enter-scope containers so each section stays self-contained.
    if (!isFormScope) {
      const nearestForm = node.closest('form');
      if (nearestForm && nearestForm !== scope && scope.contains(nearestForm)) return;
      const nearestCustom = node.closest('[data-enter-scope]');
      if (nearestCustom && nearestCustom !== scope && scope.contains(nearestCustom)) return;
    }
    const rect = node.getBoundingClientRect();
    eligible.push({ el: node, top: rect.top, left: rect.left, domIdx });
  });

  // Sort strictly top-to-bottom, then left-to-right within the same visual row.
  eligible.sort((a, b) => {
    if (Math.abs(a.top - b.top) <= ROW_TOLERANCE_PX) {
      if (Math.abs(a.left - b.left) > 1) return a.left - b.left;
      return a.domIdx - b.domIdx;
    }
    return a.top - b.top;
  });

  return eligible.map((item) => item.el);
}

export function focusField(field: NavigableField): void {
  field.focus();
  if (field instanceof HTMLInputElement) {
    const type = (field.type || 'text').toLowerCase();
    if (SELECTABLE_TEXT_TYPES.has(type)) {
      try {
        field.select();
      } catch {
        // Some input types (e.g. date, number in older browsers) do not support select().
      }
    }
  }
}

export function triggerPrimarySubmit(scope: HTMLElement): boolean {
  // 1. Explicit primary submit button inside the scope
  const explicit = scope.querySelector<HTMLButtonElement | HTMLInputElement>(
    '[data-enter-submit]:not(:disabled)'
  );
  if (explicit) {
    explicit.click();
    return true;
  }

  // 2. Native submit button inside the scope
  const submitBtn = scope.querySelector<HTMLButtonElement | HTMLInputElement>(
    'button[type="submit"]:not(:disabled), input[type="submit"]:not(:disabled)'
  );
  if (submitBtn) {
    submitBtn.click();
    return true;
  }

  // 3. Fallback to form.requestSubmit() so React onSubmit & validation run without page reload
  if (scope instanceof HTMLFormElement) {
    if (typeof scope.requestSubmit === 'function') {
      scope.requestSubmit();
      return true;
    }
  }

  // 4. For non-form daily modules (MS Sales, HSD Sales, 2T & Lubricants, AdBlue, etc.),
  //    trigger the dashboard's primary Save Day button.
  const globalSave = document.querySelector<HTMLButtonElement>(
    '[data-enter-global-submit]:not(:disabled)'
  );
  if (globalSave) {
    globalSave.click();
    return true;
  }

  return false;
}

export function advanceOrSubmitFrom(el: NavigableField): boolean {
  const scope = resolveNavigationScope(el);
  if (!scope) return false;

  const fields = getOrderedNavigableFields(scope);
  const currentIdx = fields.indexOf(el);
  if (currentIdx === -1) return false;

  if (currentIdx < fields.length - 1) {
    focusField(fields[currentIdx + 1]);
    return true;
  }

  return triggerPrimarySubmit(scope);
}

export function installDashboardEnterNavigation(): () => void {
  const openSelects = new WeakSet<HTMLSelectElement>();

  const onMouseDown = (e: MouseEvent) => {
    const target = e.target;
    if (target instanceof HTMLSelectElement) {
      openSelects.add(target);
    }
  };

  const onChange = (e: Event) => {
    const target = e.target;
    if (target instanceof HTMLSelectElement) {
      openSelects.delete(target);
    }
  };

  const onBlur = (e: FocusEvent) => {
    const target = e.target;
    if (target instanceof HTMLSelectElement) {
      openSelects.delete(target);
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.isComposing) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;

    const target = e.target;
    if (!(target instanceof Element)) return;

    // Track when a user opens a native <select> via keyboard so Enter can commit the option first.
    if (target instanceof HTMLSelectElement) {
      if (e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        openSelects.add(target);
        return;
      }
      if (e.key === 'Escape') {
        openSelects.delete(target);
        return;
      }
    }

    if (e.key !== 'Enter') return;

    // Never interfere with topbar navigation, sidebar controls, textareas, or buttons.
    if (target.closest('header, aside, nav')) return;
    if (
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLButtonElement ||
      target instanceof HTMLAnchorElement
    ) {
      return;
    }

    if (!isNavigableField(target)) return;

    // For <select> dropdowns that were opened to choose an option, let the browser
    // commit the highlighted option first, then move focus to the next field.
    if (target instanceof HTMLSelectElement && openSelects.has(target)) {
      openSelects.delete(target);
      window.setTimeout(() => {
        advanceOrSubmitFrom(target);
      }, 0);
      return;
    }

    e.preventDefault();
    advanceOrSubmitFrom(target);
  };

  document.addEventListener('mousedown', onMouseDown, true);
  document.addEventListener('change', onChange, true);
  document.addEventListener('blur', onBlur, true);
  document.addEventListener('keydown', onKeyDown, false);

  return () => {
    document.removeEventListener('mousedown', onMouseDown, true);
    document.removeEventListener('change', onChange, true);
    document.removeEventListener('blur', onBlur, true);
    document.removeEventListener('keydown', onKeyDown, false);
  };
}
