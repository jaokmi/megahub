---
name: note-polisher
description: >-
  Rewrites HTML study notes inside notes/ to be clear, high-density, and easy
  to scan using simple everyday words, intuitive real-world analogies, clean
  callouts, comparison tables, and Megahub's shared Study Board theme
  (note-theme.css). Always saves a timestamped backup in .backups/ before
  modifying any file. Use when asked to polish, rewrite, simplify, or upgrade a
  study note in notes/.
---

# Note Polisher — High-Density, Plain-English Study Note Rewriter

Transform raw or cramped HTML study notes into crisp, scannable Study Board guides that explain complex ideas with **simple everyday words** rather than heavy jargon.

## Non-Negotiable Principles

1. **Simple Words for Complex Ideas (Anti-Jargon Density)**
   - Never make a note artificially long, padded, or academic.
   - Use slightly denser, high-signal structure so you have room to unpack hard concepts with **plain, everyday words** instead of explaining jargon with more jargon.
   - Keep **100% of the factual precision**: preserve every formula, symbol, threshold, edge case, exam phrase, and shortcut from the source note.

2. **One Intuitive Real-World Analogy Per Core Concept**
   - Every major section must anchor its core idea in a concrete, relatable real-world analogy inside a butter-cream `.mh-callout--analogy` block (e.g., comparing a vector to walking directions, a determinant to how much a rubber sheet stretches, or target leakage to peeking at tomorrow's answer key).
   - Keep analogies tight (2–4 sentences) and explicitly map the analogy back to the exact math or mechanism.

3. **Scannable Visual Hierarchy**
   - Use short paragraphs (2–3 lines max), crisp `<h2>`/`<h3>` headings, and a top `.mh-toc` jump list.
   - Put side-by-side distinctions, "When to use X vs. Y", and common confusions into clean **comparison tables** (`.mh-table-wrap > table`).
   - Use Megahub's four semantic callouts purposefully—never stack empty boxes:
     - `.mh-callout--analogy` — Everyday Intuition / Analogy (butter-cream + amber bar)
     - `.mh-callout--formula` — Formula & Plain-English Translation (soft cobalt)
     - `.mh-callout--takeaway` — Quick Rule / Exam Phrase (soft mint)
     - `.mh-callout--trap` — Watch Out / Common Trap (soft coral)

4. **Safe Backup Before Every Rewrite (MANDATORY)**
   - Before editing or overwriting **any** note, copy the untouched original into `.backups/` at the repository root using a timestamped filename:
     ```text
     .backups/<original-basename>.<YYYYMMDD-HHMMSS>.bak.html
     ```
   - Verify the backup file exists and is non-empty **before** modifying the file in `notes/`. Never overwrite or delete prior backups.

5. **Protect Standalone Interactive Apps**
   - If the target file contains `<!-- standalone-app -->`, `<canvas>`, or a custom interactive visualization/mini-game script, do **not** replace its app architecture or strip its scripts. Either polish static prose sections in place or confirm scope with the user first.

## Step-by-Step Workflow

### Step 1: Inspect & Back Up
1. Read the entire source note in `notes/<file>.html` and inventory every topic, formula, table, shortcut, and exam trap so nothing is lost.
2. Create `.backups/` if missing and copy `notes/<file>.html` to `.backups/<basename>.<YYYYMMDD-HHMMSS>.bak.html`.
3. Verify the backup file size matches the original before proceeding.

### Step 2: Plan the Concept Map & Comparison Tables
1. List the core concepts covered by the note (6–12 crisp terms) for the `<html data-concepts="...">` attribute so Megahub's Wikipedia Concept Registry links other notes to this guide cleanly.
2. Identify 2–4 high-value comparison tables (e.g., types of operations, confusion pairs, pipeline steps, decision rules).
3. Draft one concrete everyday analogy per major `<h2>` section.

### Step 3: Rewrite Using Megahub's Study Board Template
Use `<html lang="en" data-mh-layout="board" data-concepts="Term 1, Term 2, ...">`. Do **not** hardcode the `← Back to Megahub` header, `../note-theme.css` link, inline concept links, or the `Related & Referenced In` footer manually—`scripts/build-index.mjs` injects and keeps all of those automatically in sync!

```html
<!DOCTYPE html>
<html lang="en" data-mh-layout="board" data-concepts="Concept A, Concept B, Concept C">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Course Code — Clear Note Title</title>
  <meta name="description" content="One concise, plain-English sentence summarizing what this guide teaches.">
  <!-- Keep MathJax / KaTeX or minimal custom math utilities here if needed -->
</head>
<body>
  <main class="mh-doc">
    <header class="mh-hero">
      <div class="mh-hero__meta">
        <span class="mh-pill">COURSE CODE</span>
        <span>Subject Domain · Study Guide</span>
      </div>
      <h1>Clear Note Title</h1>
      <p class="mh-hero__lead">Plain-English 1–2 sentence overview of what this guide unlocks.</p>
    </header>

    <nav class="mh-toc" aria-label="Contents">
      <p class="mh-toc__title">Jump to a section</p>
      <ul class="mh-toc__list">
        <li><a href="#sec-1">1. Section Heading</a></li>
      </ul>
    </nav>

    <section class="mh-section" id="sec-1">
      <h2>1. Section Heading</h2>
      <p>Clear, high-density explanation in simple everyday words.</p>

      <div class="mh-callout mh-callout--analogy">
        <span class="mh-callout__label">Everyday Analogy</span>
        <p>Concrete real-world picture mapped directly back to the concept.</p>
      </div>

      <div class="mh-table-wrap">
        <table>
          <thead>
            <tr><th>Concept</th><th>In Plain English</th><th>When to Use</th></tr>
          </thead>
          <tbody>
            <tr><td><strong>Term</strong></td><td>Simple meaning</td><td>Concrete trigger</td></tr>
          </tbody>
        </table>
      </div>

      <div class="mh-callout mh-callout--trap">
        <span class="mh-callout__label">Watch Out</span>
        <p>Exact mistake students make and the one-line fix.</p>
      </div>
    </section>
  </main>
</body>
</html>
```

### Step 4: Sync & Verify
1. Run `node scripts/build-index.mjs` to auto-inject `../note-theme.css`, `← Back to Megahub`, Wikipedia-style first-mention concept links, the `Related & Referenced In` backlinks footer, and updated `notes-manifest.js`.
2. Run `node scripts/build-index.mjs` a second time to verify `updated 0 themed note(s)` (confirming idempotency).
3. Open the polished note in the browser (both Whiteboard light and Slate Board dark modes) to verify typography, tables, formulas, tooltips, backlinks, and zero console errors.
4. Report the exact `.backups/` path alongside the polished note path so the user can compare before/after or restore anytime.
