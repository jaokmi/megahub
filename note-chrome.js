(function () {
  'use strict';

  /* ---- 1. Sync Study Board Theme (Whiteboard light <-> Slate Board dark) ---- */
  function applySavedTheme() {
    try {
      var saved = localStorage.getItem('megahub-board-theme');
      if (saved === 'dark' || saved === 'light') {
        document.documentElement.dataset.theme = saved;
      }
    } catch (e) {}
  }
  applySavedTheme();

  function wireThemeButton() {
    var btn = document.getElementById('mhThemeToggle');
    var label = document.getElementById('mhThemeLabel');
    if (!btn || !label) return;

    function sync() {
      var isDark = document.documentElement.dataset.theme === 'dark';
      btn.setAttribute('aria-pressed', String(isDark));
      label.textContent = isDark ? 'Whiteboard' : 'Slate Board';
    }

    btn.addEventListener('click', function () {
      var next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      try {
        localStorage.setItem('megahub-board-theme', next);
      } catch (e) {}
      sync();
    });

    sync();
  }

  /* ---- 2. Accessible Wikipedia Concept-Link Hover / Focus Preview Tooltip ---- */
  function wireConceptTooltips() {
    var links = document.querySelectorAll('a.concept-link[data-summary]');
    if (!links.length) return;

    var tip = document.createElement('div');
    tip.className = 'mh-tooltip';
    tip.setAttribute('role', 'tooltip');
    tip.hidden = true;

    var eyebrow = document.createElement('div');
    eyebrow.className = 'mh-tooltip__eyebrow';
    var dot = document.createElement('span');
    dot.className = 'mh-tooltip__dot';
    var domainSpan = document.createElement('span');
    eyebrow.appendChild(dot);
    eyebrow.appendChild(domainSpan);

    var titleEl = document.createElement('p');
    titleEl.className = 'mh-tooltip__title';
    var summaryEl = document.createElement('p');
    summaryEl.className = 'mh-tooltip__summary';

    tip.appendChild(eyebrow);
    tip.appendChild(titleEl);
    tip.appendChild(summaryEl);
    document.body.appendChild(tip);

    var hideTimer = null;

    function show(link) {
      clearTimeout(hideTimer);
      domainSpan.textContent = link.dataset.targetDomain || 'Related Note';
      titleEl.textContent = link.dataset.targetTitle || link.textContent;
      summaryEl.textContent = link.dataset.summary || '';

      tip.hidden = false;
      var rect = link.getBoundingClientRect();
      var tipRect = tip.getBoundingClientRect();
      var left = Math.min(
        window.innerWidth - tipRect.width - 14,
        Math.max(14, rect.left + rect.width / 2 - tipRect.width / 2)
      );
      var top = rect.bottom + 10;
      if (top + tipRect.height > window.innerHeight - 12) {
        top = Math.max(12, rect.top - tipRect.height - 10);
      }
      tip.style.left = left.toFixed(0) + 'px';
      tip.style.top = top.toFixed(0) + 'px';

      requestAnimationFrame(function () {
        tip.dataset.visible = 'true';
      });
    }

    function hide() {
      tip.dataset.visible = 'false';
      clearTimeout(hideTimer);
      hideTimer = setTimeout(function () {
        tip.hidden = true;
      }, 150);
    }

    links.forEach(function (link) {
      link.addEventListener('mouseenter', function () { show(link); });
      link.addEventListener('mouseleave', hide);
      link.addEventListener('focus', function () { show(link); });
      link.addEventListener('blur', hide);
    });

    window.addEventListener('scroll', hide, { passive: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      wireThemeButton();
      wireConceptTooltips();
    });
  } else {
    wireThemeButton();
    wireConceptTooltips();
  }
})();
