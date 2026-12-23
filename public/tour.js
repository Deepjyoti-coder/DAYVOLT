// DAYVOLT Interactive Guided Spotlight Tour — responsive, accessible, fault-tolerant.
// Never permanently blocks navigation; handles missing/hidden elements gracefully.

export const TOUR_STEPS = [
  {
    id: 'dashboard',
    page: 'today',
    selectors: ['.hero', '#content .page-heading'],
    title: 'Your Command Center',
    body: 'See your daily completion ring, XP level, streak, and active days at a glance. Built to focus on what matters today.',
  },
  {
    id: 'quests',
    page: 'today',
    selectors: ['.quests-panel', '#content .panel'],
    title: 'Daily Quests',
    body: 'Tap the check box to complete quests, earn +20 XP, and switch between days using the week strip or category filters.',
  },
  {
    id: 'braindump',
    page: 'today',
    selectors: ['.capture', '#quickButton'],
    title: 'Smart Brain Dump',
    body: 'Type (or speak) multiple wins in one line — like "Studied Python 2h, workout 45m and skincare." Review before saving.',
  },
  {
    id: 'schedule',
    page: 'schedule',
    selectors: ['.schedule-creator', '#content .panel'],
    title: 'Schedule & Routine',
    body: 'Plan one-time tasks, create recurring habits on custom days, and bulk-add tasks in seconds.',
  },
  {
    id: 'goals',
    page: 'goals',
    selectors: ['#content .goal-grid', '#content .empty', '#content .page-heading'],
    title: 'Goals & Milestones',
    body: 'Track manual goals or auto-track wins and minutes from any life system as you log daily progress.',
  },
  {
    id: 'progress',
    page: 'progress',
    selectors: ['#content .heatmap', '#content .chart', '#content .progress-top'],
    title: 'Progress & Consistency',
    body: 'Visualize your momentum with 7/30-day charts, a 28-day consistency map, and life-system balance bars.',
  },
  {
    id: 'focus',
    page: 'focus',
    selectors: ['#content .focus-panel', '#content .timer-face'],
    title: 'Focus Zone',
    body: 'Run deep-work sessions (15, 25, or 50 min). Finished sessions automatically log as wins and earn XP.',
  },
  {
    id: 'arena',
    page: 'arena',
    selectors: ['#content .arena-hero', '#content .arena-tabs', '[data-page="arena"]'],
    title: 'VOLT Arena',
    body: 'Optional social rankings using a fair 0–100 consistency score, private Squads, friend rankings, and challenges. Private by default!',
  },
];

let active = false;
let stepIdx = 0;
let hooks = null;
let overlayEl = null;
let onResizeBound = null;
let onKeyBound = null;

function findVisibleTarget(selectors) {
  for (const sel of (selectors || [])) {
    const el = document.querySelector(sel);
    if (!el) continue;
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    if (rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden') {
      return el;
    }
  }
  return null;
}

function cleanupDom() {
  if (overlayEl) {
    overlayEl.remove();
    overlayEl = null;
  }
  if (onResizeBound) {
    window.removeEventListener('resize', onResizeBound);
    window.removeEventListener('scroll', onResizeBound, true);
    onResizeBound = null;
  }
  if (onKeyBound) {
    window.removeEventListener('keydown', onKeyBound);
    onKeyBound = null;
  }
  active = false;
}

function finishTour(completed = true) {
  const cb = hooks?.onFinish;
  cleanupDom();
  if (typeof cb === 'function') cb(completed);
}

function positionSpotlight() {
  if (!active || !overlayEl) return;
  const step = TOUR_STEPS[stepIdx];
  const target = findVisibleTarget(step.selectors);
  const ring = overlayEl.querySelector('.tour-spotlight');
  const card = overlayEl.querySelector('.tour-card');
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pad = 8;

  if (target) {
    const r = target.getBoundingClientRect();
    const top = Math.max(8, r.top - pad);
    const left = Math.max(8, r.left - pad);
    const width = Math.min(vw - left - 8, r.width + pad * 2);
    const height = Math.min(vh - top - 8, r.height + pad * 2);
    ring.style.display = 'block';
    ring.style.top = `${top}px`;
    ring.style.left = `${left}px`;
    ring.style.width = `${Math.max(44, width)}px`;
    ring.style.height = `${Math.max(44, height)}px`;

    // Position tooltip smartly below, above, or centered on narrow mobile screens
    const cardRect = card.getBoundingClientRect();
    const cardW = Math.min(360, vw - 24);
    card.style.width = `${cardW}px`;

    if (vw <= 640) {
      card.style.left = `${Math.round((vw - cardW) / 2)}px`;
      card.style.top = 'auto';
      card.style.bottom = '16px';
    } else {
      card.style.bottom = 'auto';
      const spaceBelow = vh - (top + height);
      const cardH = cardRect.height || 210;
      let cardTop = spaceBelow >= cardH + 20 ? top + height + 14 : Math.max(16, top - cardH - 14);
      if (cardTop + cardH > vh - 16) cardTop = Math.max(16, Math.round((vh - cardH) / 2));
      let cardLeft = Math.max(16, Math.min(vw - cardW - 16, left));
      card.style.top = `${cardTop}px`;
      card.style.left = `${cardLeft}px`;
    }
  } else {
    ring.style.display = 'none';
    const cardW = Math.min(380, vw - 28);
    card.style.width = `${cardW}px`;
    card.style.left = `${Math.round((vw - cardW) / 2)}px`;
    card.style.top = '50%';
    card.style.bottom = 'auto';
    card.style.transform = 'translateY(-50%)';
    return;
  }
  card.style.transform = 'none';
}

function renderStep() {
  if (!active) return;
  const step = TOUR_STEPS[stepIdx];
  if (hooks?.navigate) hooks.navigate(step.page);

  const isFirst = stepIdx === 0;
  const isLast = stepIdx === TOUR_STEPS.length - 1;
  const pct = Math.round(((stepIdx + 1) / TOUR_STEPS.length) * 100);

  if (!overlayEl) {
    overlayEl = document.createElement('div');
    overlayEl.className = 'tour-overlay';
    overlayEl.setAttribute('role', 'dialog');
    overlayEl.setAttribute('aria-modal', 'true');
    overlayEl.setAttribute('aria-label', 'DAYVOLT guided tour');
    overlayEl.innerHTML = `<div class="tour-spotlight" aria-hidden="true"></div><div class="tour-card"></div>`;
    document.body.appendChild(overlayEl);
    overlayEl.addEventListener('click', (e) => {
      if (e.target === overlayEl) finishTour(false);
    });
  }

  const card = overlayEl.querySelector('.tour-card');
  card.innerHTML = `
    <div class="tour-top">
      <span class="tour-step-badge">TOUR ${stepIdx + 1} / ${TOUR_STEPS.length}</span>
      <button type="button" class="tour-skip" data-tour-action="skip">Skip</button>
    </div>
    <div class="tour-progress"><div style="width:${pct}%"></div></div>
    <h3>${step.title}</h3>
    <p>${step.body}</p>
    <div class="tour-actions">
      <button type="button" class="btn small outline" data-tour-action="back" ${isFirst ? 'disabled' : ''}>Back</button>
      <button type="button" class="btn small primary" data-tour-action="${isLast ? 'finish' : 'next'}">${isLast ? 'Finish tour' : 'Next'}</button>
    </div>
  `;

  card.querySelectorAll('[data-tour-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.tourAction;
      if (act === 'skip') finishTour(false);
      else if (act === 'finish') finishTour(true);
      else if (act === 'back' && stepIdx > 0) { stepIdx--; renderStep(); }
      else if (act === 'next' && stepIdx < TOUR_STEPS.length - 1) { stepIdx++; renderStep(); }
    });
  });

  // Scroll target into view after route render settles
  requestAnimationFrame(() => {
    const target = findVisibleTarget(step.selectors);
    if (target) {
      try { target.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch {}
    }
    setTimeout(() => {
      positionSpotlight();
      card.querySelector('[data-tour-action="next"], [data-tour-action="finish"]')?.focus();
    }, 120);
  });
}

export function startTour(options = {}) {
  cleanupDom();
  hooks = options;
  stepIdx = 0;
  active = true;

  onResizeBound = () => positionSpotlight();
  onKeyBound = (e) => {
    if (!active) return;
    if (e.key === 'Escape') { e.preventDefault(); finishTour(false); }
    else if (e.key === 'ArrowRight') {
      if (stepIdx < TOUR_STEPS.length - 1) { stepIdx++; renderStep(); }
      else finishTour(true);
    } else if (e.key === 'ArrowLeft' && stepIdx > 0) {
      stepIdx--; renderStep();
    }
  };
  window.addEventListener('resize', onResizeBound);
  window.addEventListener('scroll', onResizeBound, true);
  window.addEventListener('keydown', onKeyBound);

  renderStep();
}

export function stopTour() {
  cleanupDom();
}
