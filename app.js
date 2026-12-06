(function () {
  'use strict';

  var manifest = window.MEGAHUB_MANIFEST;
  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var DOMAIN_TONES = {
    'Mathematics': 'blue',
    'Data & ML': 'coral',
    'Text & Viz': 'mint',
    'Cloud': 'amber',
    'Study Guide': 'plum',
  };

  var TONE_VARS = {
    blue:  { color: 'var(--m-blue)',  soft: 'var(--m-blue-soft)',  rim: 'var(--m-blue-rim)' },
    coral: { color: 'var(--m-coral)', soft: 'var(--m-coral-soft)', rim: 'var(--m-coral-rim)' },
    mint:  { color: 'var(--m-mint)',  soft: 'var(--m-mint-soft)',  rim: 'var(--m-mint-rim)' },
    amber: { color: 'var(--m-amber)', soft: 'var(--m-amber-soft)', rim: 'var(--m-amber-rim)' },
    plum:  { color: 'var(--m-plum)',  soft: 'var(--m-plum-soft)',  rim: 'var(--m-plum-rim)' },
  };

  // Gentle, candid pinboard micro-tilts (barely noticeable, never scrappy; snaps to 0deg on hover)
  var CARD_TILTS = ['-0.42deg', '0.38deg', '0.32deg', '-0.36deg', '-0.3deg', '0.4deg'];

  var els = {
    scrollProgress: document.getElementById('scrollProgress'),
    syncStamp: document.getElementById('syncStamp'),
    themeToggle: document.getElementById('themeToggle'),
    themeLabel: document.getElementById('themeLabel'),
    statGuides: document.getElementById('statGuides'),
    statDomains: document.getElementById('statDomains'),
    statSections: document.getElementById('statSections'),
    statUpdated: document.getElementById('statUpdated'),
    ledgerStatus: document.getElementById('ledgerStatus'),
    deskSentinel: document.getElementById('deskSentinel'),
    commandDesk: document.getElementById('commandDesk'),
    searchInput: document.getElementById('searchInput'),
    searchKbd: document.getElementById('searchKbd'),
    searchClear: document.getElementById('searchClear'),
    domainFilters: document.getElementById('domainFilters'),
    sortGroup: document.getElementById('sortGroup'),
    resultsCount: document.getElementById('resultsCount'),
    resetFiltersBtn: document.getElementById('resetFiltersBtn'),
    notesGrid: document.getElementById('notesGrid'),
    emptyState: document.getElementById('emptyState'),
    emptyStateCopy: document.getElementById('emptyStateCopy'),
    emptyResetBtn: document.getElementById('emptyResetBtn'),
    missingManifestState: document.getElementById('missingManifestState'),
    drawerBackdrop: document.getElementById('drawerBackdrop'),
    outlineDrawer: document.getElementById('outlineDrawer'),
    drawerFolio: document.getElementById('drawerFolio'),
    drawerCode: document.getElementById('drawerCode'),
    drawerDomain: document.getElementById('drawerDomain'),
    drawerTitle: document.getElementById('drawerTitle'),
    drawerSummary: document.getElementById('drawerSummary'),
    drawerFile: document.getElementById('drawerFile'),
    drawerSectionCount: document.getElementById('drawerSectionCount'),
    drawerList: document.getElementById('drawerList'),
    drawerGraph: document.getElementById('drawerGraph'),
    drawerLinkCount: document.getElementById('drawerLinkCount'),
    drawerLinksWrap: document.getElementById('drawerLinksWrap'),
    drawerOpenLink: document.getElementById('drawerOpenLink'),
    drawerClose: document.getElementById('drawerClose'),
  };

  var state = {
    notes: [],
    activeDomain: 'All',
    query: '',
    sortBy: 'recent',
    lastDrawerTrigger: null,
  };

  function getTone(domain) {
    return DOMAIN_TONES[domain] || 'plum';
  }

  function isSafeHref(href) {
    return typeof href === 'string' && /^notes\/[^\0\\]+$/i.test(href) && !href.includes('..');
  }

  /* ---- Board Theme Switcher (Default: Whiteboard Light <-> Evening Slate Dark) ---- */
  function syncThemeUI() {
    var isDark = document.documentElement.dataset.theme === 'dark';
    els.themeToggle.setAttribute('aria-pressed', String(isDark));
    els.themeLabel.textContent = isDark ? 'Whiteboard' : 'Slate Board';
  }

  els.themeToggle.addEventListener('click', function () {
    var next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('megahub-board-theme', next);
    } catch (e) {}
    syncThemeUI();
  });
  syncThemeUI();

  /* ---- Scroll Progress & Sticky Marker Tray ---- */
  function updateScrollProgress() {
    if (!els.scrollProgress) return;
    var maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    var ratio = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
    els.scrollProgress.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
  }

  window.addEventListener('scroll', updateScrollProgress, { passive: true });
  window.addEventListener('resize', updateScrollProgress, { passive: true });

  if ('IntersectionObserver' in window && els.deskSentinel && els.commandDesk) {
    var sentinelObserver = new IntersectionObserver(
      function (entries) {
        els.commandDesk.dataset.scrolled = String(!entries[0].isIntersecting);
      },
      { threshold: 0 }
    );
    sentinelObserver.observe(els.deskSentinel);
  }

  /* ---- Numeral Settle for Board Stats ---- */
  function animateCount(el, target) {
    if (!el) return;
    if (reducedMotion || target <= 0) {
      el.textContent = String(target);
      return;
    }
    var duration = 480;
    var start = performance.now();
    function tick(now) {
      var p = Math.min(1, (now - start) / duration);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = String(Math.round(eased * target));
      if (p < 1) {
        requestAnimationFrame(tick);
      } else {
        el.textContent = String(target);
      }
    }
    requestAnimationFrame(tick);
  }

  /* ---- Dynamic Subject Marker Pills ---- */
  function renderDomainFilters() {
    els.domainFilters.textContent = '';

    var counts = new Map();
    state.notes.forEach(function (note) {
      var domain = note.domain || 'Study Guide';
      counts.set(domain, (counts.get(domain) || 0) + 1);
    });

    var domains = ['All'].concat(Array.from(counts.keys()).sort());
    domains.forEach(function (domain) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'filter-tab';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(state.activeDomain === domain));
      btn.dataset.domain = domain;

      if (domain !== 'All') {
        var tone = TONE_VARS[getTone(domain)];
        btn.style.setProperty('--tab-color', tone.color);
        btn.style.setProperty('--tab-soft', tone.soft);
        btn.style.setProperty('--tab-rim', tone.rim);

        var dot = document.createElement('span');
        dot.className = 'filter-tab__dot';
        dot.setAttribute('aria-hidden', 'true');
        btn.appendChild(dot);
      }

      btn.appendChild(document.createTextNode(domain));

      var countSpan = document.createElement('span');
      countSpan.className = 'filter-tab__count';
      countSpan.textContent = String(domain === 'All' ? state.notes.length : counts.get(domain) || 0);
      btn.appendChild(countSpan);

      btn.addEventListener('click', function () {
        if (state.activeDomain === domain) return;
        state.activeDomain = domain;
        els.domainFilters.querySelectorAll('.filter-tab').forEach(function (tab) {
          tab.setAttribute('aria-selected', String(tab.dataset.domain === domain));
        });
        renderCards();
      });

      els.domainFilters.appendChild(btn);
    });
  }

  /* ---- Chapter Outline Drawer ---- */
  function openDrawer(note, triggerEl) {
    state.lastDrawerTrigger = triggerEl || document.activeElement;
    els.outlineDrawer.dataset.tone = getTone(note.domain);
    els.drawerFolio.textContent = '#' + note.folio;
    if (note.courseCode) {
      els.drawerCode.textContent = note.courseCode;
      els.drawerCode.hidden = false;
    } else {
      els.drawerCode.hidden = true;
    }
    els.drawerDomain.textContent = note.domain;
    els.drawerTitle.textContent = note.title;
    els.drawerSummary.textContent = note.summary;
    els.drawerFile.textContent = note.filename + ' · ' + note.sizeKB + ' KB · Updated ' + note.updatedAt;
    els.drawerSectionCount.textContent = note.sectionCount + (note.sectionCount === 1 ? ' chapter' : ' chapters');

    els.drawerList.textContent = '';
    note.headings.forEach(function (heading) {
      var li = document.createElement('li');
      li.textContent = heading;
      els.drawerList.appendChild(li);
    });

    var outgoing = Array.isArray(note.outgoingLinks) ? note.outgoingLinks : [];
    var backlinks = Array.isArray(note.backlinks) ? note.backlinks : [];
    var totalGraphLinks = outgoing.length + backlinks.length;

    if (els.drawerGraph && els.drawerLinksWrap) {
      els.drawerLinksWrap.textContent = '';
      if (totalGraphLinks > 0) {
        els.drawerGraph.hidden = false;
        els.drawerLinkCount.textContent = totalGraphLinks + (totalGraphLinks === 1 ? ' connection' : ' connections');

        if (backlinks.length > 0) {
          var blLabel = document.createElement('p');
          blLabel.className = 'drawer__rel-group-label';
          blLabel.textContent = 'Referenced In (Backlinks)';
          els.drawerLinksWrap.appendChild(blLabel);

          backlinks.forEach(function (b) {
            var a = document.createElement('a');
            a.className = 'drawer__rel-link';
            a.setAttribute('href', isSafeHref(b.sourceHref) ? b.sourceHref : '#');
            var t = document.createElement('span');
            t.className = 'drawer__rel-title';
            t.textContent = b.sourceTitle;
            var terms = document.createElement('span');
            terms.className = 'drawer__rel-terms';
            terms.textContent = 'Mentions: ' + (b.terms || []).join(', ');
            a.appendChild(t);
            a.appendChild(terms);
            els.drawerLinksWrap.appendChild(a);
          });
        }

        if (outgoing.length > 0) {
          var outLabel = document.createElement('p');
          outLabel.className = 'drawer__rel-group-label';
          outLabel.textContent = 'Links Out To';
          els.drawerLinksWrap.appendChild(outLabel);

          outgoing.forEach(function (o) {
            var a = document.createElement('a');
            a.className = 'drawer__rel-link';
            a.setAttribute('href', isSafeHref(o.targetHref) ? o.targetHref : '#');
            var t = document.createElement('span');
            t.className = 'drawer__rel-title';
            t.textContent = o.targetTitle;
            var terms = document.createElement('span');
            terms.className = 'drawer__rel-terms';
            terms.textContent = 'Via: ' + (o.terms || []).join(', ');
            a.appendChild(t);
            a.appendChild(terms);
            els.drawerLinksWrap.appendChild(a);
          });
        }
      } else {
        els.drawerGraph.hidden = true;
      }
    }

    els.drawerOpenLink.setAttribute('href', isSafeHref(note.href) ? note.href : '#');

    els.drawerBackdrop.hidden = false;
    els.outlineDrawer.hidden = false;
    els.outlineDrawer.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';

    requestAnimationFrame(function () {
      els.drawerBackdrop.dataset.open = 'true';
      els.outlineDrawer.dataset.open = 'true';
      els.drawerClose.focus();
    });
  }

  function closeDrawer() {
    if (els.outlineDrawer.hidden) return;
    els.drawerBackdrop.dataset.open = 'false';
    els.outlineDrawer.dataset.open = 'false';
    els.outlineDrawer.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';

    var finish = function () {
      els.drawerBackdrop.hidden = true;
      els.outlineDrawer.hidden = true;
      if (state.lastDrawerTrigger && typeof state.lastDrawerTrigger.focus === 'function') {
        state.lastDrawerTrigger.focus();
      }
      state.lastDrawerTrigger = null;
    };

    if (reducedMotion) {
      finish();
    } else {
      setTimeout(finish, 260);
    }
  }

  els.drawerClose.addEventListener('click', closeDrawer);
  els.drawerBackdrop.addEventListener('click', closeDrawer);

  /* ---- Card Builder (100% DOM API, Zero innerHTML XSS Risk) ---- */
  function createNoteCard(note, idx) {
    var card = document.createElement('article');
    card.className = 'note-card';
    card.dataset.tone = getTone(note.domain);
    card.style.setProperty('--tilt', CARD_TILTS[idx % CARD_TILTS.length]);

    // Top row: magnet dot, folio #, course badge, domain pill
    var top = document.createElement('div');
    top.className = 'note-card__top';

    var idGroup = document.createElement('div');
    idGroup.className = 'note-card__id-group';

    var pinDot = document.createElement('span');
    pinDot.className = 'note-card__pin-dot';
    pinDot.setAttribute('aria-hidden', 'true');
    idGroup.appendChild(pinDot);

    var folio = document.createElement('span');
    folio.className = 'note-card__folio';
    folio.textContent = '#' + note.folio;
    idGroup.appendChild(folio);

    if (note.courseCode) {
      var code = document.createElement('span');
      code.className = 'note-card__code';
      code.textContent = note.courseCode;
      idGroup.appendChild(code);
    }

    var domain = document.createElement('span');
    domain.className = 'note-card__domain';
    domain.textContent = note.domain;

    top.appendChild(idGroup);
    top.appendChild(domain);
    card.appendChild(top);

    // Main title (stretched link) + summary
    var main = document.createElement('div');
    main.className = 'note-card__main';

    var h2 = document.createElement('h2');
    h2.className = 'note-card__title';

    var link = document.createElement('a');
    link.className = 'note-card__link';
    link.setAttribute('href', isSafeHref(note.href) ? note.href : '#');
    link.textContent = note.title;
    h2.appendChild(link);
    main.appendChild(h2);

    var summary = document.createElement('p');
    summary.className = 'note-card__summary';
    summary.textContent = note.summary;
    main.appendChild(summary);
    card.appendChild(main);

    // Footer metadata + Outline trigger + Open cue
    var footer = document.createElement('div');
    footer.className = 'note-card__footer';

    var meta = document.createElement('div');
    meta.className = 'note-card__meta';

    var metaParts = [];
    if (note.sectionCount > 0) {
      metaParts.push(note.sectionCount + (note.sectionCount === 1 ? ' chapter' : ' chapters'));
    }
    var backCount = Array.isArray(note.backlinks) ? note.backlinks.length : 0;
    var outCount = Array.isArray(note.outgoingLinks) ? note.outgoingLinks.length : 0;
    if (backCount > 0) {
      metaParts.push(backCount + (backCount === 1 ? ' backlink' : ' backlinks'));
    } else if (outCount > 0) {
      metaParts.push(outCount + (outCount === 1 ? ' linked guide' : ' linked guides'));
    }
    metaParts.push(note.sizeKB + ' KB');
    metaParts.push(note.updatedAt);

    metaParts.forEach(function (part, i) {
      if (i > 0) {
        var sep = document.createElement('span');
        sep.className = 'note-card__meta-sep';
        sep.setAttribute('aria-hidden', 'true');
        sep.textContent = '·';
        meta.appendChild(sep);
      }
      var span = document.createElement('span');
      span.textContent = part;
      meta.appendChild(span);
    });

    var actions = document.createElement('div');
    actions.className = 'note-card__actions';

    if (Array.isArray(note.headings) && note.headings.length > 0) {
      var outlineBtn = document.createElement('button');
      outlineBtn.type = 'button';
      outlineBtn.className = 'note-card__outline-btn';
      outlineBtn.textContent = 'Outline';
      outlineBtn.setAttribute('aria-label', 'Inspect chapter outline for ' + note.title);
      outlineBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        openDrawer(note, outlineBtn);
      });
      actions.appendChild(outlineBtn);
    }

    var openCue = document.createElement('span');
    openCue.className = 'note-card__open-cue';
    openCue.setAttribute('aria-hidden', 'true');
    openCue.textContent = 'Read \u2197';
    actions.appendChild(openCue);

    footer.appendChild(meta);
    footer.appendChild(actions);
    card.appendChild(footer);

    return card;
  }

  /* ---- Filter, Sort & Render ---- */
  function getVisibleNotes() {
    var q = state.query.trim().toLowerCase();
    var filtered = state.notes.filter(function (note) {
      if (state.activeDomain !== 'All' && note.domain !== state.activeDomain) {
        return false;
      }
      if (!q) return true;
      var haystack = [
        note.title,
        note.courseCode || '',
        note.domain,
        note.summary,
        note.filename,
        (note.concepts || []).join(' '),
        (note.headings || []).join(' '),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.indexOf(q) !== -1;
    });

    filtered.sort(function (a, b) {
      if (state.sortBy === 'title') {
        return a.title.localeCompare(b.title);
      }
      if (state.sortBy === 'sections') {
        return b.sectionCount - a.sectionCount || a.title.localeCompare(b.title);
      }
      return b.mtimeMs - a.mtimeMs || a.title.localeCompare(b.title);
    });

    return filtered;
  }

  function renderCards() {
    var visible = getVisibleNotes();
    var isFiltered = state.activeDomain !== 'All' || state.query.trim().length > 0;

    els.notesGrid.textContent = '';
    visible.forEach(function (note, idx) {
      els.notesGrid.appendChild(createNoteCard(note, idx));
    });

    els.resetFiltersBtn.hidden = !isFiltered;
    els.searchClear.hidden = state.query.length === 0;
    els.searchKbd.hidden = state.query.length > 0;

    if (visible.length === 0) {
      els.emptyState.hidden = false;
      els.emptyStateCopy.textContent = state.query
        ? 'No guides matched "' + state.query.trim() + '"' + (state.activeDomain !== 'All' ? ' in ' + state.activeDomain : '') + '.'
        : 'No guides pinned in ' + state.activeDomain + '.';
      els.resultsCount.textContent = '0 of ' + state.notes.length + ' guides pinned';
    } else {
      els.emptyState.hidden = true;
      els.resultsCount.textContent =
        visible.length === state.notes.length
          ? state.notes.length + ' guides pinned on the board'
          : 'Showing ' + visible.length + ' of ' + state.notes.length + ' guides';
    }

    updateScrollProgress();
  }

  function resetAllFilters() {
    state.query = '';
    state.activeDomain = 'All';
    els.searchInput.value = '';
    els.domainFilters.querySelectorAll('.filter-tab').forEach(function (tab) {
      tab.setAttribute('aria-selected', String(tab.dataset.domain === 'All'));
    });
    renderCards();
  }

  /* ---- Input & Keyboard Wiring ---- */
  els.searchInput.addEventListener('input', function () {
    state.query = els.searchInput.value;
    renderCards();
  });

  els.searchClear.addEventListener('click', function () {
    state.query = '';
    els.searchInput.value = '';
    els.searchInput.focus();
    renderCards();
  });

  if (els.sortGroup) {
    els.sortGroup.addEventListener('click', function (e) {
      var btn = e.target.closest('.sort-btn');
      if (!btn || !btn.dataset.sort) return;
      state.sortBy = btn.dataset.sort;
      els.sortGroup.querySelectorAll('.sort-btn').forEach(function (b) {
        b.setAttribute('aria-pressed', String(b === btn));
      });
      renderCards();
    });
  }

  els.resetFiltersBtn.addEventListener('click', resetAllFilters);
  els.emptyResetBtn.addEventListener('click', resetAllFilters);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (!els.outlineDrawer.hidden) {
        closeDrawer();
      } else if (state.query.length > 0) {
        state.query = '';
        els.searchInput.value = '';
        renderCards();
      }
      return;
    }

    if (
      e.key === '/' &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      document.activeElement !== els.searchInput &&
      els.outlineDrawer.hidden &&
      !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)
    ) {
      e.preventDefault();
      els.searchInput.focus();
    }
  });

  /* ---- Initialize from Window Manifest ---- */
  function init() {
    if (!manifest || !Array.isArray(manifest.notes)) {
      els.missingManifestState.hidden = false;
      els.resultsCount.textContent = 'Manifest missing';
      els.ledgerStatus.textContent = 'Not Indexed';
      return;
    }

    state.notes = manifest.notes;

    var domainsSet = new Set();
    var totalSections = 0;
    var latestDate = '—';

    state.notes.forEach(function (n) {
      if (n.domain) domainsSet.add(n.domain);
      totalSections += Number(n.sectionCount) || 0;
      if (n.updatedAt && (latestDate === '—' || n.updatedAt > latestDate)) {
        latestDate = n.updatedAt;
      }
    });

    animateCount(els.statGuides, state.notes.length);
    animateCount(els.statDomains, domainsSet.size);
    animateCount(els.statSections, totalSections);
    els.statUpdated.textContent = latestDate;

    if (manifest.generatedAt) {
      els.syncStamp.textContent = 'Synced ' + manifest.generatedAt.slice(0, 10);
    }

    renderDomainFilters();
    renderCards();
  }

  init();
})();
