import fs from 'node:fs';
import path from 'node:path';

/* ==========================================================================
   1. Entity Decoding & Quote-Aware HTML Helpers
   ========================================================================== */
const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  mdash: '\u2014',
  ndash: '\u2013',
  bull: '\u2022',
  middot: '\u00B7',
  times: '\u00D7',
  divide: '\u00F7',
  minus: '\u2212',
  plusmn: '\u00B1',
  rarr: '\u2192',
  larr: '\u2190',
  harr: '\u2194',
  rArr: '\u21D2',
  ne: '\u2260',
  le: '\u2264',
  ge: '\u2265',
  deg: '\u00B0',
  radic: '\u221A',
  sup2: '\u00B2',
  sup3: '\u00B3',
  theta: '\u03B8',
  pi: '\u03C0',
  sigma: '\u03C3',
  mu: '\u03BC',
  hellip: '\u2026',
  lsquo: '\u2018',
  rsquo: '\u2019',
  ldquo: '\u201C',
  rdquo: '\u201D',
  copy: '\u00A9',
  trade: '\u2122',
  parallel: '\u2225',
  perp: '\u22A5',
  infin: '\u221E',
};

const ENTITY_RE = /&(?:#x([0-9a-fA-F]{1,6})|#([0-9]{1,7})|([a-zA-Z][a-zA-Z0-9]{1,12}));/g;

export function decodeEntities(str) {
  if (!str) return '';
  return str.replace(ENTITY_RE, (full, hex, dec, named) => {
    if (named && Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, named)) {
      return NAMED_ENTITIES[named];
    }
    const code = hex ? parseInt(hex, 16) : dec ? parseInt(dec, 10) : NaN;
    if (Number.isInteger(code) && code >= 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff)) {
      try {
        return String.fromCodePoint(code);
      } catch {
        return full;
      }
    }
    return full;
  });
}

function escapeHtmlAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Quote-aware tag stripper so attributes like data-puml="T -right-> F" never break tag boundaries.
const TAG_RE = /<(?:[^>"']|"[^"]*"|'[^']*')*>/g;

export function stripTags(html) {
  if (!html) return '';
  return decodeEntities(html.replace(TAG_RE, ' '))
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?)\]])/g, '$1')
    .replace(/([(\[])\s+/g, '$1')
    .trim();
}

function stripNonContentBlocks(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<template\b[^>]*>[\s\S]*?<\/template>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ');
}

function stripChromeSections(html) {
  return html
    .replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<aside\b[^>]*>[\s\S]*?<\/aside>/gi, ' ');
}

/* ==========================================================================
   2. Idempotent Stripping of Prior Megahub Injections
   ========================================================================== */
export function stripPriorInjections(rawHtml) {
  return rawHtml
    .replace(/\r?\n?<!-- megahub-theme:head:start -->[\s\S]*?<!-- megahub-theme:head:end -->\r?\n?/g, '\n')
    .replace(/\r?\n?<!-- megahub-theme:bar:start -->[\s\S]*?<!-- megahub-theme:bar:end -->\r?\n?/g, '\n')
    .replace(/\r?\n?<!-- auto-links:footer:start -->[\s\S]*?<!-- auto-links:footer:end -->\r?\n?/g, '\n')
    .replace(
      /<!-- auto-links:start --><a\b[^>]*class=["'][^"']*concept-link[^"']*["'][^>]*>([\s\S]*?)<\/a><!-- auto-links:end -->/g,
      '$1'
    );
}

/* ==========================================================================
   3. Standalone App / Mini-Game Detection (Protect Interactive Visualizations)
   ========================================================================== */
export function isStandaloneApp(rawHtml) {
  if (/<!--\s*standalone-app\s*-->/i.test(rawHtml) || /data-megahub-standalone/i.test(rawHtml)) {
    return true;
  }
  if (/<!--\s*megahub-theme\s*-->/i.test(rawHtml) || /data-mh-layout\s*=\s*["']board["']/i.test(rawHtml)) {
    return false;
  }
  if (/<canvas\b/i.test(rawHtml)) {
    return true;
  }
  const inlineScriptChars = [...rawHtml.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].reduce(
    (sum, m) => sum + m[1].length,
    0
  );
  return inlineScriptChars > 15000;
}

/* ==========================================================================
   4. Metadata, Domain & Tone Classification
   ========================================================================== */
const DOMAIN_TONES = {
  Mathematics: 'blue',
  'Data & ML': 'coral',
  'Text & Viz': 'mint',
  Cloud: 'amber',
  'Study Guide': 'plum',
};

function getTone(domain) {
  return DOMAIN_TONES[domain] || 'plum';
}

function isCleanText(text) {
  return Boolean(text) && !text.includes('${') && !text.includes('{{');
}

function normalizeForCompare(str) {
  return str.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function humanizeFilename(filename) {
  return filename
    .replace(/\.html?$/i, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTagTexts(html, tagName) {
  const re = new RegExp(`<${tagName}\\b([^>]*)>([\\s\\S]*?)<\\/${tagName}>`, 'gi');
  const out = [];
  let m;
  while ((m = re.exec(html)) !== null) {
    const attrs = m[1] || '';
    if (/\b(?:hidden|no-print|sr-only)\b/i.test(attrs) || /id\s*=\s*["']emptyState["']/i.test(attrs)) {
      continue;
    }
    const text = stripTags(m[2]);
    if (isCleanText(text) && text.length >= 2) {
      out.push(text);
    }
  }
  return out;
}

function extractScriptTopics(rawHtml) {
  const scripts = [...rawHtml.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  const topics = [];
  const seen = new Set();

  const addTopic = (raw) => {
    const clean = decodeEntities(
      raw
        .replace(/\\n/g, ' ')
        .replace(/\\'/g, "'")
        .replace(/\\"/g, '"')
        .replace(TAG_RE, ' ')
    )
      .replace(/\s+/g, ' ')
      .trim();
    if (!isCleanText(clean) || clean.length < 4 || clean.length > 110) return;
    if (/^(https?:|#|rgba?\(|var\(|true|false|null|none|auto)/i.test(clean)) return;
    const key = normalizeForCompare(clean);
    if (!key || seen.has(key)) return;
    seen.add(key);
    topics.push(clean);
  };

  for (const script of scripts) {
    const blockRe =
      /\b(?:STUDY_TOPICS|TOPICS|MODULES|CHAPTERS|PRINCIPLES|GOALS|SECTIONS)\s*=\s*\[([\s\S]*?)\n[ \t]*\];/g;
    let blockMatch;
    while ((blockMatch = blockRe.exec(script)) !== null) {
      const body = blockMatch[1];
      const propRe = /^([ \t]+)(?:title|name)\s*:\s*(['"`])((?:\\.|(?!\2)[^\\\r\n])+)\2/gm;
      const matches = [];
      let pm;
      while ((pm = propRe.exec(body)) !== null) {
        matches.push({ indent: pm[1].length, value: pm[3] });
      }
      if (matches.length === 0) continue;
      const minIndent = Math.min(...matches.map((m) => m.indent));
      for (const m of matches) {
        if (m.indent <= minIndent + 1) {
          addTopic(m.value);
        }
      }
    }
  }

  return topics;
}

function extractCourseCode(title, h1List, mainText) {
  const codeRe = /\b(?:[A-Z]{2,4}\d[A-Z]\d{2}|[A-Z]{2,4}-[A-Z]\d{2})\b/;
  for (const source of [title, ...h1List.slice(0, 2), mainText.slice(0, 4000)]) {
    if (!source) continue;
    const m = source.match(codeRe);
    if (m) return m[0];
  }
  return null;
}

function classifyDomain(courseCode, title, h1) {
  const headerText = `${courseCode || ''} ${title || ''} ${h1 || ''}`;
  if (/\bCLF-C02\b|\bAWS\b|\bCloud\b/i.test(headerText)) return 'Cloud';
  if (/\bCIA2E01\b|\bText\b|\bSocial Media\b|\bVisuali[sz]ation\b|\bData Viz\b/i.test(headerText)) return 'Text & Viz';
  if (/\bCMA1C03\b|\bCMATHS\b|\bVectors?\b|\bMatri(?:x|ces)\b|\bLinear Algebra\b|\bCalculus\b/i.test(headerText)) return 'Mathematics';
  if (/\bCDA2C0[25]\b|\bDMBA\b|\bMachine Learning\b|\bData Mining\b|\bPredictive\b|\bBusiness Analytics\b/i.test(headerText)) return 'Data & ML';
  return 'Study Guide';
}

function truncateText(str, maxLen = 175) {
  if (str.length <= maxLen) return str;
  const cut = str.slice(0, maxLen - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > maxLen * 0.6 ? cut.slice(0, lastSpace) : cut).trim()}\u2026`;
}

function extractSummary(cleanHtml, mainHtml, title, headings) {
  const metaRe = /<meta\b([^>]*name\s*=\s*["']description["'][^>]*)>/i;
  const metaMatch = cleanHtml.match(metaRe);
  if (metaMatch) {
    const contentMatch = metaMatch[1].match(/content\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const metaDesc = decodeEntities((contentMatch?.[1] || contentMatch?.[2] || '').trim());
    if (isCleanText(metaDesc) && metaDesc.length >= 25) {
      return truncateText(metaDesc);
    }
  }

  const normTitle = normalizeForCompare(title);

  const leadRe =
    /<(?:p|div)\b([^>]*class\s*=\s*["'][^"']*(?:hero-sub|hero__lead|subtitle|lead|tagline|hero-desc|intro)[^"']*["'][^>]*)>([\s\S]*?)<\/(?:p|div)>/gi;
  let lm;
  while ((lm = leadRe.exec(mainHtml)) !== null) {
    const attrs = lm[1] || '';
    if (/\b(?:hidden|no-print|sr-only)\b/i.test(attrs)) continue;
    const text = stripTags(lm[2]);
    if (
      isCleanText(text) &&
      text.length >= 30 &&
      text.length <= 320 &&
      !/^\d+\.\s/.test(text) &&
      normalizeForCompare(text) !== normTitle
    ) {
      return truncateText(text);
    }
  }

  const pRe = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
  let pm;
  while ((pm = pRe.exec(mainHtml)) !== null) {
    const attrs = pm[1] || '';
    if (/\b(?:hidden|no-print|sr-only|empty|hint|caption|footer)\b/i.test(attrs)) continue;
    const text = stripTags(pm[2]);
    if (
      isCleanText(text) &&
      text.length >= 45 &&
      text.length <= 360 &&
      !/^(?:try searching|\d+\.\s)/i.test(text) &&
      normalizeForCompare(text) !== normTitle
    ) {
      return truncateText(text);
    }
  }

  if (headings.length > 0) {
    return truncateText(`Covers ${headings.slice(0, 3).join(' · ')}.`);
  }

  return 'Standalone interactive HTML study guide.';
}

/* ==========================================================================
   5. Wikipedia-Style Concept Registry Extraction
   ========================================================================== */
const STOP_CONCEPTS = new Set([
  'introduction', 'overview', 'summary', 'conclusion', 'background', 'context',
  'example', 'examples', 'note', 'notes', 'tip', 'tips', 'warning', 'trap',
  'exam trap', 'exam traps', 'key takeaway', 'takeaway', 'takeaways', 'analogy',
  'real world analogy', 'quick cheatsheet', 'study guide', 'complete study guide',
  'textbook', 'comprehensive textbook', 'the big picture', 'big picture',
  'test format', 'core definitions', 'core rules', 'definitions', 'rules',
  'formula', 'formulas', 'step', 'steps', 'method', 'methods', 'comparison',
  'relationship', 'composition', 'distribution', 'trend over time', 'practice',
  'glossary', 'quiz', 'checklist', 'common mistakes', 'good habits', 'why',
  'what', 'when', 'how', 'result', 'results', 'output', 'input', 'model',
  'models', 'data', 'system', 'systems', 'table', 'chart', 'charts', 'value',
  'values', 'type', 'types', 'case', 'cases', 'case study', 'case studies',
  'problem', 'solution', 'answer', 'question', 'questions', 'check', 'verify',
  'verification', 'shortcut', 'shortcuts', 'ready to write exam phrases',
  'speed', 'ethics', 'business', 'decision', 'decisions', 'evaluation',
  'performance', 'accuracy', 'precision', 'recall', 'python', 'alteryx',
  'feature', 'features', 'target', 'label', 'labels', 'training', 'testing',
  'general', 'basic', 'basics', 'advanced', 'foundation', 'foundations',
  'pillar 1', 'pillar 2', 'pillar 3', 'pillar 4', 'part 1', 'part 2',
  'top 5 exam traps to avoid', 'speed & verification shortcuts',
]);

const ALLOWED_SINGLE_TERMS = new Set([
  'tf-idf', 'apriori', 'eigenvalue', 'eigenvalues', 'determinant', 'determinants',
  'orthogonality', 'orthogonal', 'collinearity', 'collinear', 'vectorization',
  'tokenization', 'stemming', 'lemmatization', 'backpropagation', 'overfitting',
  'underfitting', 'regularization', 'k-means', 'dendrogram', 'silhouette',
  'xgboost', 'keybert', 'bertopic', 'serverless', 'transpose', 'singular',
  'dot product', 'sigmoid', 'residuals', 'shufflesplit', 'bagging', 'boosting',
  'regression', 'classification', 'clustering', 'normalization', 'standardization',
  'imputation', 'outliers', 'multicollinearity', 'heteroscedasticity',
  'scalars', 'vectors', 'matrices', 'matrix', 'vector', 'entropy', 'impurity',
  'pruning', 'perceptron', 'embeddings', 'n-grams', 'sentiment', 'spacy',
  'cloudfront', 'dynamodb', 'redshift', 'sagemaker', 'cloudtrail', 'cloudwatch',
  'well-architected', 'autoscaling',
]);

function cleanConceptCandidate(raw) {
  let s = stripTags(raw)
    .replace(/^[⚠★•·\-–—]+\s*/, '')
    // Strip leading numbering like "1.2 Pillar 2: ", "Topic 3A ", "0 ", "7. "
    .replace(/^(?:Topic|Chapter|Module|Section|Pillar)\s+[0-9A-Za-z.]+\s*[:—–\-]?\s*/i, '')
    .replace(/^\d+(?:\.\d+)*[A-Za-z]?\s*[:.)\-–—]?\s*/, '')
    // Strip trailing parentheticals like "(E03 & P02)" or "(CMA1C03)"
    .replace(/\s*\([^)]{1,30}\)\s*$/g, '')
    .replace(/[:;,.!?]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!s || s.length < 4 || s.length > 48) return null;
  if (/[${}<>\\/=,]/.test(s)) return null;
  if (/^\d+$/.test(s)) return null;

  const lower = s.toLowerCase();
  if (STOP_CONCEPTS.has(lower)) return null;

  const words = s.split(/\s+/).filter(Boolean);
  if (words.length > 5) return null;

  if (words.length === 1) {
    const cleanWord = lower.replace(/[^a-z0-9-]/g, '');
    const isStrongAcronym = /^[A-Z][A-Z0-9-]{2,7}$/.test(s) && !/^(THE|AND|FOR|NOT|USE|ALL|NEW|ONE|TWO)$/.test(s);
    if (!ALLOWED_SINGLE_TERMS.has(cleanWord) && !isStrongAcronym) {
      return null;
    }
  } else {
    // Reject vague multi-word phrases starting with "the " / "how " / "why " / "a "
    if (/^(?:how|why|what|when|where|using|understanding|introduction to|overview of|complete|quick|top \d+)\b/i.test(lower)) {
      return null;
    }
  }

  return s;
}

function splitHeadingIntoConcepts(heading) {
  const results = [];
  const cleaned = cleanConceptCandidate(heading);
  if (cleaned) results.push(cleaned);

  // Also split compound headings on " & ", ": ", " — ", " vs. ", ", "
  const base = heading
    .replace(/^(?:Topic|Chapter|Module|Section|Pillar)\s+[0-9A-Za-z.]+\s*[:—–\-]?\s*/i, '')
    .replace(/^\d+(?:\.\d+)*[A-Za-z]?\s*[:.)\-–—]?\s*/, '')
    .replace(/\s*\([^)]{1,30}\)\s*/g, ' ');

  for (const part of base.split(/\s*(?:&|\band\b|:|—|–|\bvs\.?\b|,)\s*/i)) {
    const c = cleanConceptCandidate(part);
    if (c) results.push(c);
  }
  return results;
}

function extractNoteConcepts(cleanHtml, contentSource, title, headings) {
  const candidates = []; // { term, priority }
  const seen = new Set();

  const add = (raw, priority) => {
    const c = cleanConceptCandidate(raw);
    if (!c) return;
    const key = c.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push({ term: c, priority });
  };

  // 1. Explicit data-concepts="Term A, Term B" attributes (highest priority = 4)
  const attrRe = /\bdata-concepts\s*=\s*(?:"([^"]+)"|'([^']+)')/gi;
  let am;
  while ((am = attrRe.exec(cleanHtml)) !== null) {
    const val = decodeEntities(am[1] || am[2] || '');
    for (const piece of val.split(/[,;|]/)) {
      add(piece, 4);
    }
  }

  // 2. Core title phrases (priority = 3)
  for (const piece of splitHeadingIntoConcepts(title)) {
    add(piece, 3);
  }

  // 3. Main headings H1-H3 + extracted outline headings (priority = 2)
  const allHeadings = [
    ...extractTagTexts(contentSource, 'h1'),
    ...extractTagTexts(contentSource, 'h2'),
    ...extractTagTexts(contentSource, 'h3'),
    ...headings,
  ];
  for (const h of allHeadings) {
    for (const piece of splitHeadingIntoConcepts(h)) {
      add(piece, 2);
    }
  }

  // 4. Bolded glossary definitions: <strong>Term</strong>: or <b>Term</b> — (priority = 1)
  const glossRe = /<(?:strong|b)\b[^>]*>([^<]{3,44})<\/(?:strong|b)>\s*(?::|—|–|&mdash;|&ndash;|\s+is\s+|\s+are\s+)/gi;
  let gm;
  let glossCount = 0;
  while ((gm = glossRe.exec(contentSource)) !== null && glossCount < 20) {
    const before = candidates.length;
    add(gm[1], 1);
    if (candidates.length > before) glossCount++;
  }

  return candidates;
}

function buildConceptRegistry(records) {
  // Map lowercase term -> { term, noteId, noteTitle, noteFilename, noteHref, noteDomain, noteSummary, priority }
  const registry = new Map();

  for (const rec of records) {
    for (const { term, priority } of rec.conceptCandidates) {
      const key = term.toLowerCase();
      const existing = registry.get(key);
      if (!existing || priority > existing.priority) {
        registry.set(key, {
          term,
          key,
          noteId: rec.note.id,
          noteRelPath: rec.relPath,
          noteTitle: rec.note.title,
          noteFilename: rec.note.filename,
          noteHref: rec.note.href,
          noteDomain: rec.note.domain,
          noteSummary: rec.note.summary,
          priority,
        });
      }
    }
  }

  return registry;
}

/* ==========================================================================
   6. HTML-Safe First-Mention Auto-Linker & Wikipedia Footer Builder
   ========================================================================== */
const FORBIDDEN_LINK_TAGS = new Set([
  'head', 'script', 'style', 'code', 'pre', 'kbd', 'samp', 'svg', 'math',
  'template', 'noscript', 'textarea', 'select', 'option', 'button', 'a',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'title', 'nav', 'header', 'footer',
  'figcaption',
]);

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link',
  'meta', 'param', 'source', 'track', 'wbr',
]);

function relativeNoteHref(fromRelPath, toRelPath) {
  const fromDir = path.posix.dirname(fromRelPath.replace(/\\/g, '/'));
  const toPosix = toRelPath.replace(/\\/g, '/');
  const rel = path.posix.relative(fromDir === '.' ? '' : fromDir, toPosix);
  return rel
    .split('/')
    .map((seg) => (seg === '.' || seg === '..' ? seg : encodeURIComponent(seg)))
    .join('/');
}

function relativeRootPrefix(relPath) {
  const segments = relPath.split(/[/\\]/).filter(Boolean);
  // notes/foo.html -> 1 segment inside notes/ -> '../'
  // notes/sub/foo.html -> 2 segments -> '../../'
  return '../'.repeat(Math.max(1, segments.length));
}

function splitAroundMath(text) {
  // Protects $$...$$, \[...\], \(...\), and $...$ LaTeX spans from concept linking
  const mathRe = /(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|(?<!\\)\$(?!\s)[^$\r\n]{1,180}?(?<!\s)\$)/g;
  const parts = [];
  let last = 0;
  let m;
  while ((m = mathRe.exec(text)) !== null) {
    if (m.index > last) {
      parts.push({ isMath: false, text: text.slice(last, m.index) });
    }
    parts.push({ isMath: true, text: m[0] });
    last = m.index + m[0].length;
  }
  if (last < text.length) {
    parts.push({ isMath: false, text: text.slice(last) });
  }
  return parts;
}

function autoLinkHtml(baseHtml, currentRec, registry, { mutate = true } = {}) {
  // Eligible concepts belong to OTHER notes (never self-link)
  const targets = Array.from(registry.values())
    .filter((entry) => entry.noteId !== currentRec.note.id)
    // Match longest phrases first so "Multiple Linear Regression" beats "Linear Regression"
    .sort((a, b) => b.term.length - a.term.length || b.priority - a.priority);

  if (targets.length === 0) {
    return { html: baseHtml, outgoing: [] };
  }

  // Compile one combined alternation regex for fast scanning (split case-sensitive acronyms vs case-insensitive terms)
  const byKey = new Map();
  const patterns = [];
  for (const t of targets) {
    byKey.set(t.key, t);
    patterns.push(escapeRegExp(t.term));
  }
  const combinedRe = new RegExp(`(?<![A-Za-z0-9_])(${patterns.join('|')})(?![A-Za-z0-9_])`, 'gi');

  const linkedTerms = new Set();
  const outgoingMap = new Map(); // targetNoteId -> { ...meta, terms: [] }
  const MAX_LINKS_PER_NOTE = 16;

  // Tokenize HTML into comments, tags, and text nodes
  const tokenRe = /(<!--[\s\S]*?-->|<\/?[a-zA-Z][^>]*?(?:"[^"]*"|'[^']*'|[^>])*>)/g;
  const tagStack = [];
  let forbiddenDepth = 0;
  let inBody = false;
  let out = '';
  let lastIndex = 0;
  let m;

  const processTextNode = (text) => {
    if (!inBody || forbiddenDepth > 0 || linkedTerms.size >= MAX_LINKS_PER_NOTE || !text.trim()) {
      return text;
    }

    const segments = splitAroundMath(text);
    let changed = false;

    const rebuilt = segments
      .map((seg) => {
        if (seg.isMath || linkedTerms.size >= MAX_LINKS_PER_NOTE) return seg.text;

        combinedRe.lastIndex = 0;
        return seg.text.replace(combinedRe, (matched) => {
          if (linkedTerms.size >= MAX_LINKS_PER_NOTE) return matched;
          const key = matched.toLowerCase();
          if (linkedTerms.has(key)) return matched;

          const entry = byKey.get(key);
          if (!entry) return matched;

          // For short all-caps acronyms (<= 4 chars like AWS, IAM, VPC, ROC, AUC, MAE, NER), require uppercase match
          if (entry.term.length <= 4 && entry.term === entry.term.toUpperCase() && matched !== entry.term) {
            return matched;
          }

          linkedTerms.add(key);
          changed = true;

          let record = outgoingMap.get(entry.noteId);
          if (!record) {
            record = {
              targetId: entry.noteId,
              targetTitle: entry.noteTitle,
              targetHref: entry.noteHref,
              relativeHref: relativeNoteHref(currentRec.relPath, entry.noteRelPath),
              targetDomain: entry.noteDomain,
              targetSummary: entry.noteSummary,
              terms: [],
            };
            outgoingMap.set(entry.noteId, record);
          }
          record.terms.push(entry.term);

          if (!mutate) return matched;

          return (
            `<!-- auto-links:start -->` +
            `<a class="concept-link" href="${escapeHtmlAttr(record.relativeHref)}" ` +
            `data-target-title="${escapeHtmlAttr(entry.noteTitle)}" ` +
            `data-target-domain="${escapeHtmlAttr(entry.noteDomain)}" ` +
            `data-summary="${escapeHtmlAttr(entry.noteSummary)}">${matched}</a>` +
            `<!-- auto-links:end -->`
          );
        });
      })
      .join('');

    return changed && mutate ? rebuilt : text;
  };

  while ((m = tokenRe.exec(baseHtml)) !== null) {
    if (m.index > lastIndex) {
      out += processTextNode(baseHtml.slice(lastIndex, m.index));
    }

    const token = m[0];
    out += token;
    lastIndex = m.index + token.length;

    if (token.startsWith('<!--')) continue;

    const tagMatch = token.match(/^<(\/?)([a-zA-Z][a-zA-Z0-9-]*)/);
    if (!tagMatch) continue;
    const isClose = tagMatch[1] === '/';
    const tagName = tagMatch[2].toLowerCase();
    const isSelfClosing = token.endsWith('/>') || VOID_TAGS.has(tagName);

    if (tagName === 'body') {
      inBody = !isClose;
    }

    if (!isClose && !isSelfClosing) {
      tagStack.push(tagName);
      if (FORBIDDEN_LINK_TAGS.has(tagName)) forbiddenDepth++;
    } else if (isClose) {
      for (let i = tagStack.length - 1; i >= 0; i--) {
        if (tagStack[i] === tagName) {
          const popped = tagStack.splice(i);
          for (const p of popped) {
            if (FORBIDDEN_LINK_TAGS.has(p)) forbiddenDepth = Math.max(0, forbiddenDepth - 1);
          }
          break;
        }
      }
    }
  }

  if (lastIndex < baseHtml.length) {
    out += processTextNode(baseHtml.slice(lastIndex));
  }

  return {
    html: mutate ? out : baseHtml,
    outgoing: Array.from(outgoingMap.values()),
  };
}

/* ==========================================================================
   7. Theme & Wikipedia Footer Injection Builders
   ========================================================================== */
function buildThemeHeadBlock(rootPrefix, tone) {
  return [
    '<!-- megahub-theme:head:start -->',
    `<link rel="stylesheet" href="${rootPrefix}note-theme.css">`,
    `<script>(function(){try{var t=localStorage.getItem('megahub-board-theme');if(t==='dark'||t==='light'){document.documentElement.dataset.theme=t;}document.documentElement.classList.add('mh-themed');document.documentElement.dataset.mhTone='${tone}';}catch(e){}})();</script>`,
    `<script defer src="${rootPrefix}note-chrome.js"></script>`,
    '<!-- megahub-theme:head:end -->',
  ].join('\n');
}

function buildTopbarBlock(rootPrefix, note) {
  const badgeText = note.courseCode ? `${note.courseCode} · ${note.domain}` : note.domain;
  return [
    '<!-- megahub-theme:bar:start -->',
    '<header class="mh-topbar" aria-label="Megahub navigation">',
    '  <div class="mh-topbar__inner">',
    '    <div class="mh-topbar__left">',
    `      <a class="mh-back" href="${rootPrefix}index.html">&larr; Back to Megahub</a>`,
    `      <span class="mh-topbar__badge"><span class="mh-topbar__dot" aria-hidden="true"></span>${escapeHtmlText(badgeText)}</span>`,
    '    </div>',
    '    <button type="button" class="mh-theme-btn" id="mhThemeToggle" aria-label="Switch board theme" aria-pressed="false">',
    '      <span class="mh-theme-btn__dot" aria-hidden="true"></span>',
    '      <span id="mhThemeLabel">Slate Board</span>',
    '    </button>',
    '  </div>',
    '</header>',
    '<!-- megahub-theme:bar:end -->',
  ].join('\n');
}

function buildRelatedFooterBlock(note, relPath, outgoing, backlinks) {
  const coveredChips = (note.concepts || [])
    .slice(0, 10)
    .map((c) => `<span class="mh-related__chip">${escapeHtmlText(c)}</span>`)
    .join('');

  const outgoingItems = outgoing
    .map(
      (o) =>
        `<li class="mh-related__item"><a href="${escapeHtmlAttr(o.relativeHref)}">` +
        `<span class="mh-related__item-title">${escapeHtmlText(o.targetTitle)}</span>` +
        `<span class="mh-related__item-terms">Linked via: ${escapeHtmlText(o.terms.join(', '))}</span>` +
        `</a></li>`
    )
    .join('');

  const backlinkItems = backlinks
    .map((b) => {
      const href = relativeNoteHref(relPath, b.sourceRelPath);
      return (
        `<li class="mh-related__item"><a href="${escapeHtmlAttr(href)}">` +
        `<span class="mh-related__item-title">${escapeHtmlText(b.sourceTitle)}</span>` +
        `<span class="mh-related__item-terms">Mentions: ${escapeHtmlText(b.terms.join(', '))}</span>` +
        `</a></li>`
      );
    })
    .join('');

  return [
    '<!-- auto-links:footer:start -->',
    '<section class="mh-related" aria-label="Related notes and backlinks">',
    '  <div class="mh-related__head">',
    '    <h2 class="mh-related__title">Related &amp; Referenced In</h2>',
    '    <span class="mh-related__sub">auto-linked study graph</span>',
    '  </div>',
    '  <div class="mh-related__grid">',
    '    <div class="mh-related__col">',
    '      <h3>Concepts Covered Here</h3>',
    coveredChips ? `      <div class="mh-related__chips">${coveredChips}</div>` : '',
    outgoingItems
      ? `      <h3>References Other Guides</h3>\n      <ul class="mh-related__list">${outgoingItems}</ul>`
      : '      <p class="mh-related__empty">No outgoing concept links to other guides yet.</p>',
    '    </div>',
    '    <div class="mh-related__col">',
    '      <h3>Referenced In (Backlinks)</h3>',
    backlinkItems
      ? `      <ul class="mh-related__list">${backlinkItems}</ul>`
      : '      <p class="mh-related__empty">No other guides link back to this note yet.</p>',
    '    </div>',
    '  </div>',
    '</section>',
    '<!-- auto-links:footer:end -->',
  ]
    .filter(Boolean)
    .join('\n');
}

function injectSharedThemeAndFooter(html, note, relPath, outgoing, backlinks) {
  const rootPrefix = relativeRootPrefix(relPath);
  const tone = getTone(note.domain);
  const headBlock = buildThemeHeadBlock(rootPrefix, tone);
  const barBlock = buildTopbarBlock(rootPrefix, note);
  const footerBlock = buildRelatedFooterBlock(note, relPath, outgoing, backlinks);

  let updated = html;

  // Ensure <html> carries class="mh-themed" and data-mh-tone="<tone>" idempotently
  updated = updated.replace(/<html\b([^>]*)>/i, (_full, attrs) => {
    let nextAttrs = attrs.replace(/\s*data-mh-tone\s*=\s*["'][^"']*["']/gi, '');
    if (/\bclass\s*=\s*["']([^"']*)["']/i.test(nextAttrs)) {
      nextAttrs = nextAttrs.replace(/\bclass\s*=\s*["']([^"']*)["']/i, (_m, cls) => {
        const parts = cls.split(/\s+/).filter(Boolean);
        if (!parts.includes('mh-themed')) parts.push('mh-themed');
        return `class="${parts.join(' ')}"`;
      });
    } else {
      nextAttrs += ' class="mh-themed"';
    }
    return `<html${nextAttrs} data-mh-tone="${tone}">`;
  });

  // Inject stylesheet + chrome script right before </head>
  if (/<\/head>/i.test(updated)) {
    updated = updated.replace(/<\/head>/i, `${headBlock}\n</head>`);
  }

  // Inject '← Back to Megahub' topbar right after <body ...>
  if (/<body\b[^>]*>/i.test(updated)) {
    updated = updated.replace(/(<body\b[^>]*>)/i, `$1\n${barBlock}`);
  }

  // Inject Wikipedia-style Related & Referenced In footer right before </body>
  if (/<\/body>/i.test(updated)) {
    updated = updated.replace(/<\/body>/i, `${footerBlock}\n</body>`);
  }

  return updated;
}

/* ==========================================================================
   8. Directory Collector & Two-Pass Scanner / Sync Pipeline
   ========================================================================== */
function collectHtmlFiles(dir, baseDir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name.startsWith('_') || entry.isSymbolicLink()) {
      continue;
    }
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectHtmlFiles(fullPath, baseDir, acc);
    } else if (entry.isFile() && /\.html?$/i.test(entry.name)) {
      acc.push({
        fullPath,
        relPath: path.relative(baseDir, fullPath),
      });
    }
  }
  return acc;
}

function buildGraph(notesDir, { writeFiles = false } = {}) {
  const files = collectHtmlFiles(notesDir, notesDir);
  const records = [];

  // ---- Pass 1: Read notes, strip prior injections, extract metadata & concept candidates ----
  for (const { fullPath, relPath } of files) {
    let rawDisk;
    let stat;
    try {
      rawDisk = fs.readFileSync(fullPath, 'utf8');
      stat = fs.statSync(fullPath);
    } catch {
      continue;
    }

    const standalone = isStandaloneApp(rawDisk);
    const baseHtml = standalone ? rawDisk : stripPriorInjections(rawDisk);

    const segments = relPath.split(/[/\\]/).filter(Boolean);
    const filename = segments[segments.length - 1];
    const href = `notes/${segments.map((s) => encodeURIComponent(s)).join('/')}`;
    const id = segments
      .join('-')
      .replace(/\.html?$/i, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    const hasMath = /MathJax|katex/i.test(baseHtml);
    const hasInteractive =
      /<canvas\b/i.test(baseHtml) ||
      /<input\b[^>]*type\s*=\s*["']range["']/i.test(baseHtml) ||
      /\b(?:STUDY_TOPICS|quiz|flashcard|switchView|tab-btn)\b/i.test(baseHtml);

    const cleanHtml = stripNonContentBlocks(baseHtml);
    const mainMatch = cleanHtml.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
    const bodyMatch = cleanHtml.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
    const contentSource = stripChromeSections(mainMatch ? mainMatch[1] : bodyMatch ? bodyMatch[1] : cleanHtml);

    const rawTitle = (cleanHtml.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i) || [])[1];
    const h1List = extractTagTexts(contentSource, 'h1');
    const title = (rawTitle ? stripTags(rawTitle) : '') || h1List[0] || humanizeFilename(filename);

    const normTitle = normalizeForCompare(title);
    const normH1 = h1List[0] ? normalizeForCompare(h1List[0]) : '';

    const dedupeHeadings = (list) => {
      const out = [];
      const seen = new Set();
      for (const item of list) {
        const key = normalizeForCompare(item);
        if (!key || key === normTitle || key === normH1 || seen.has(key)) continue;
        seen.add(key);
        out.push(item);
      }
      return out;
    };

    let headings = dedupeHeadings(extractTagTexts(contentSource, 'h2'));
    if (headings.length < 2) {
      const h3s = dedupeHeadings(extractTagTexts(contentSource, 'h3'));
      if (h3s.length >= 2) headings = h3s;
    }
    if (headings.length < 3) {
      const scriptTopics = dedupeHeadings(extractScriptTopics(baseHtml));
      if (scriptTopics.length >= 2) {
        headings = dedupeHeadings([...scriptTopics, ...headings]);
      }
    }

    const mainText = stripTags(contentSource);
    const courseCode = extractCourseCode(title, h1List, mainText);
    const domain = classifyDomain(courseCode, title, h1List[0] || '');
    const summary = extractSummary(cleanHtml, contentSource, title, headings);
    const conceptCandidates = extractNoteConcepts(cleanHtml, contentSource, title, headings);

    records.push({
      fullPath,
      relPath,
      rawDisk,
      baseHtml,
      standalone,
      conceptCandidates,
      note: {
        id,
        folio: '00',
        filename,
        href,
        title,
        courseCode,
        domain,
        summary,
        headings: headings.slice(0, 16),
        sectionCount: headings.length,
        sizeKB: Math.round((stat.size / 1024) * 10) / 10,
        updatedAt: stat.mtime.toISOString().slice(0, 10),
        mtimeMs: Math.round(stat.mtimeMs),
        hasMath,
        hasInteractive,
        isStandalone: standalone,
        concepts: [],
        outgoingLinks: [],
        backlinks: [],
      },
    });
  }

  // Build global Concept Registry
  const registry = buildConceptRegistry(records);

  // Attach owned concepts to each note
  const conceptsByNote = new Map();
  for (const entry of registry.values()) {
    if (!conceptsByNote.has(entry.noteId)) conceptsByNote.set(entry.noteId, []);
    conceptsByNote.get(entry.noteId).push(entry.term);
  }
  for (const rec of records) {
    rec.note.concepts = (conceptsByNote.get(rec.note.id) || []).slice(0, 14);
  }

  // ---- Pass 2: First-mention auto-linking & backlink graph calculation ----
  const backlinksByTarget = new Map(); // targetNoteId -> Array<{ sourceId, sourceRelPath, sourceTitle, sourceHref, sourceDomain, terms }>
  const linkedResults = new Map(); // noteId -> { html, outgoing }

  for (const rec of records) {
    if (rec.standalone) {
      linkedResults.set(rec.note.id, { html: rec.rawDisk, outgoing: [] });
      continue;
    }

    const res = autoLinkHtml(rec.baseHtml, rec, registry, { mutate: writeFiles });
    linkedResults.set(rec.note.id, res);

    rec.note.outgoingLinks = res.outgoing.map((o) => ({
      targetId: o.targetId,
      targetTitle: o.targetTitle,
      targetHref: o.targetHref,
      targetDomain: o.targetDomain,
      terms: o.terms,
    }));

    for (const o of res.outgoing) {
      if (!backlinksByTarget.has(o.targetId)) backlinksByTarget.set(o.targetId, []);
      backlinksByTarget.get(o.targetId).push({
        sourceId: rec.note.id,
        sourceRelPath: rec.relPath,
        sourceTitle: rec.note.title,
        sourceHref: rec.note.href,
        sourceDomain: rec.note.domain,
        terms: o.terms,
      });
    }
  }

  // Attach symmetric backlinks to every note (including standalone apps so hub shows who references them!)
  for (const rec of records) {
    const bl = backlinksByTarget.get(rec.note.id) || [];
    rec.note.backlinks = bl.map((b) => ({
      sourceId: b.sourceId,
      sourceTitle: b.sourceTitle,
      sourceHref: b.sourceHref,
      sourceDomain: b.sourceDomain,
      terms: b.terms,
    }));
  }

  // ---- Pass 3 (optional writeFiles): Inject shared theme + inline links + footer idempotently ----
  let updatedFiles = 0;
  if (writeFiles) {
    for (const rec of records) {
      if (rec.standalone) continue;
      const { html: linkedHtml, outgoing } = linkedResults.get(rec.note.id);
      const backlinks = backlinksByTarget.get(rec.note.id) || [];
      const finalHtml = injectSharedThemeAndFooter(linkedHtml, rec.note, rec.relPath, outgoing, backlinks);

      if (finalHtml !== rec.rawDisk) {
        const beforeStat = fs.statSync(rec.fullPath);
        fs.writeFileSync(rec.fullPath, finalHtml, 'utf8');
        // Preserve original file mtime so auto-linking doesn't scramble "Recently Updated" dates
        try {
          fs.utimesSync(rec.fullPath, beforeStat.atime, beforeStat.mtime);
        } catch {}
        const st = fs.statSync(rec.fullPath);
        rec.note.sizeKB = Math.round((st.size / 1024) * 10) / 10;
        updatedFiles++;
      }
    }
  }

  // Deterministic sort: newest updated first, tie-broken alphabetically by title
  const notes = records.map((r) => r.note);
  notes.sort((a, b) => b.mtimeMs - a.mtimeMs || a.title.localeCompare(b.title));
  notes.forEach((note, idx) => {
    note.folio = String(idx + 1).padStart(2, '0');
  });

  const conceptsList = Array.from(registry.values())
    .sort((a, b) => a.term.localeCompare(b.term))
    .map((e) => ({
      term: e.term,
      noteId: e.noteId,
      noteTitle: e.noteTitle,
      noteHref: e.noteHref,
      noteDomain: e.noteDomain,
    }));

  return {
    manifest: {
      generatedAt: new Date().toISOString(),
      noteCount: notes.length,
      conceptCount: conceptsList.length,
      notes,
      concepts: conceptsList,
    },
    updatedFiles,
  };
}

// Read-only scan (safe for HTTP GET in serve.mjs — never mutates files on disk)
export function scanNotes(notesDir) {
  return buildGraph(notesDir, { writeFiles: false }).manifest;
}

export function formatManifestJs(manifest) {
  const safeJson = JSON.stringify(manifest, null, 2).replace(/</g, '\\u003c');
  return `// Auto-generated by scripts/build-index.mjs — do not edit manually.\nwindow.MEGAHUB_MANIFEST = ${safeJson};\n`;
}

// Full build sync: applies shared theme + Wikipedia auto-links + backlink footers to standard notes & writes manifest
export function writeManifest(rootDir, { applyTransforms = true } = {}) {
  const notesDir = path.join(rootDir, 'notes');
  const { manifest, updatedFiles } = buildGraph(notesDir, { writeFiles: applyTransforms });
  const targetPath = path.join(rootDir, 'notes-manifest.js');
  const content = formatManifestJs(manifest);

  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      fs.writeFileSync(targetPath, content, 'utf8');
      return { manifest, targetPath, updatedFiles };
    } catch (err) {
      lastErr = err;
      if (err && (err.code === 'EBUSY' || err.code === 'EPERM')) {
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60 * (attempt + 1));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}
