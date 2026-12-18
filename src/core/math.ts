function escapeHtml(text: string): string {
  return text
    .replace(/&/gu, '&amp;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
    .replace(/"/gu, '&quot;')
    .replace(/'/gu, '&#39;');
}

const SYMBOLS: Record<string, string> = {
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  epsilon: 'ϵ',
  varepsilon: 'ε',
  zeta: 'ζ',
  eta: 'η',
  theta: 'θ',
  iota: 'ι',
  kappa: 'κ',
  lambda: 'λ',
  mu: 'μ',
  nu: 'ν',
  xi: 'ξ',
  pi: 'π',
  rho: 'ρ',
  sigma: 'σ',
  tau: 'τ',
  upsilon: 'υ',
  phi: 'ϕ',
  varphi: 'φ',
  chi: 'χ',
  psi: 'ψ',
  omega: 'ω',
  Gamma: 'Γ',
  Delta: 'Δ',
  Theta: 'Θ',
  Lambda: 'Λ',
  Xi: 'Ξ',
  Pi: 'Π',
  Sigma: 'Σ',
  Phi: 'Φ',
  Psi: 'Ψ',
  Omega: 'Ω',
  le: '≤',
  leq: '≤',
  ge: '≥',
  geq: '≥',
  ne: '≠',
  neq: '≠',
  approx: '≈',
  equiv: '≡',
  sim: '∼',
  propto: '∝',
  perp: '⊥',
  parallel: '∥',
  in: '∈',
  notin: '∉',
  subset: '⊂',
  subseteq: '⊆',
  supset: '⊃',
  cup: '∪',
  cap: '∩',
  emptyset: '∅',
  forall: '∀',
  exists: '∃',
  to: '→',
  rightarrow: '→',
  leftarrow: '←',
  leftrightarrow: '↔',
  Rightarrow: '⇒',
  Leftrightarrow: '⇔',
  implies: '⟹',
  iff: '⟺',
  mapsto: '↦',
  times: '×',
  cdot: '·',
  div: '÷',
  pm: '±',
  mp: '∓',
  circ: '∘',
  oplus: '⊕',
  otimes: '⊗',
  nabla: '∇',
  partial: '∂',
  infty: '∞',
  ell: 'ℓ',
  hbar: 'ℏ',
  angle: '∠',
  prime: '′',
  ldots: '…',
  dots: '…',
  cdots: '⋯',
  langle: '⟨',
  rangle: '⟩',
  Vert: '‖',
  vert: '|',
};

const BIG_OPS: Record<string, { readonly glyph: string; readonly isText?: boolean }> = {
  sum: { glyph: '∑' },
  prod: { glyph: '∏' },
  int: { glyph: '∫' },
  iint: { glyph: '∬' },
  oint: { glyph: '∮' },
  bigcup: { glyph: '⋃' },
  bigcap: { glyph: '⋂' },
  lim: { glyph: 'lim', isText: true },
  max: { glyph: 'max', isText: true },
  min: { glyph: 'min', isText: true },
  sup: { glyph: 'sup', isText: true },
  inf: { glyph: 'inf', isText: true },
};

const FUNCTIONS = new Set([
  'sin',
  'cos',
  'tan',
  'log',
  'ln',
  'exp',
  'det',
  'dim',
  'ker',
  'rank',
  'tr',
  'diag',
  'arg',
  'mod',
  'Re',
  'Im',
]);

const BLACKBOARD: Record<string, string> = {
  C: 'ℂ',
  E: '𝔼',
  F: '𝔽',
  N: 'ℕ',
  P: 'ℙ',
  Q: 'ℚ',
  R: 'ℝ',
  Z: 'ℤ',
  '1': '𝟙',
};

const MATRIX_DELIMS: Record<string, readonly [string, string]> = {
  pmatrix: ['(', ')'],
  bmatrix: ['[', ']'],
  Bmatrix: ['{', '}'],
  vmatrix: ['|', '|'],
  Vmatrix: ['‖', '‖'],
  matrix: ['', ''],
  cases: ['{', ''],
};

interface ParserState {
  readonly src: string;
  pos: number;
}

function skipWs(st: ParserState): void {
  while (st.pos < st.src.length && /\s/u.test(st.src[st.pos])) {
    st.pos += 1;
  }
}

function readGroup(st: ParserState, open = '{', close = '}'): string {
  skipWs(st);
  if (st.pos >= st.src.length) return '';
  if (st.src[st.pos] !== open) {
    if (st.src[st.pos] === '\\') {
      const start = st.pos;
      st.pos += 1;
      if (st.pos < st.src.length && /[A-Za-z]/u.test(st.src[st.pos])) {
        while (st.pos < st.src.length && /[A-Za-z]/u.test(st.src[st.pos])) st.pos += 1;
      } else if (st.pos < st.src.length) {
        st.pos += 1;
      }
      return st.src.slice(start, st.pos);
    }
    const ch = st.src[st.pos];
    st.pos += 1;
    return ch;
  }

  let depth = 0;
  const start = st.pos + 1;
  while (st.pos < st.src.length) {
    const ch = st.src[st.pos];
    if (ch === '\\') {
      st.pos += 2;
      continue;
    }
    if (ch === open) depth += 1;
    else if (ch === close) {
      depth -= 1;
      if (depth === 0) {
        const inner = st.src.slice(start, st.pos);
        st.pos += 1;
        return inner;
      }
    }
    st.pos += 1;
  }
  return st.src.slice(start);
}

function readCmd(st: ParserState): string {
  st.pos += 1;
  if (st.pos >= st.src.length) return '';
  if (/[A-Za-z]/u.test(st.src[st.pos])) {
    const start = st.pos;
    while (st.pos < st.src.length && /[A-Za-z]/u.test(st.src[st.pos])) st.pos += 1;
    return st.src.slice(start, st.pos);
  }
  const ch = st.src[st.pos];
  st.pos += 1;
  return ch;
}

function readEnvBody(st: ParserState, envName: string): string {
  const beginTag = `\\begin{${envName}}`;
  const endTag = `\\end{${envName}}`;
  let depth = 1;
  const start = st.pos;
  while (st.pos < st.src.length) {
    if (st.src.startsWith(beginTag, st.pos)) {
      depth += 1;
      st.pos += beginTag.length;
    } else if (st.src.startsWith(endTag, st.pos)) {
      depth -= 1;
      if (depth === 0) {
        const body = st.src.slice(start, st.pos);
        st.pos += endTag.length;
        return body;
      }
      st.pos += endTag.length;
    } else {
      st.pos += 1;
    }
  }
  return st.src.slice(start);
}

function renderMatrixHtml(envName: string, body: string): string {
  const rows = body
    .trim()
    .split(/\\\\/u)
    .map((r) => r.trim())
    .filter(Boolean);
  const delims = MATRIX_DELIMS[envName] ?? ['', ''];
  const rowsHtml = rows
    .map((row) => {
      const cells = row
        .split('&')
        .map((cell) => `<td class="xpp-math-cell">${renderSequence(cell.trim())}</td>`)
        .join('');
      return `<tr>${cells}</tr>`;
    })
    .join('');

  const left = delims[0]
    ? `<span class="xpp-math-delim" aria-hidden="true">${escapeHtml(delims[0])}</span>`
    : '';
  const right = delims[1]
    ? `<span class="xpp-math-delim" aria-hidden="true">${escapeHtml(delims[1])}</span>`
    : '';
  return `<span class="xpp-math-matrix-wrap">${left}<table class="xpp-math-matrix"><tbody>${rowsHtml}</tbody></table>${right}</span>`;
}

function renderAtom(st: ParserState): { html: string; isBigOp: boolean } {
  skipWs(st);
  if (st.pos >= st.src.length) return { html: '', isBigOp: false };

  const ch = st.src[st.pos];
  if (ch === '{') {
    const inner = readGroup(st);
    return { html: `<span>${renderSequence(inner)}</span>`, isBigOp: false };
  }

  if (ch === '\\') {
    const cmd = readCmd(st);
    if (!cmd) return { html: '', isBigOp: false };

    if (cmd === ',' || cmd === ':' || cmd === '!') {
      return { html: '<span class="xpp-math-space-sm"></span>', isBigOp: false };
    }
    if (cmd === ';' || cmd === ' ' || cmd === 'quad') {
      return { html: '<span class="xpp-math-space-md"></span>', isBigOp: false };
    }
    if (cmd === '{' || cmd === '}' || cmd === '%' || cmd === '&' || cmd === '_' || cmd === '$') {
      return { html: `<span class="xpp-math-op">${escapeHtml(cmd)}</span>`, isBigOp: false };
    }
    if (cmd === '|') {
      return { html: '<span class="xpp-math-op">‖</span>', isBigOp: false };
    }
    if (cmd === 'left' || cmd === 'right' || cmd === 'big' || cmd === 'Big') {
      skipWs(st);
      if (st.pos >= st.src.length) return { html: '', isBigOp: false };
      if (st.src[st.pos] === '.') {
        st.pos += 1;
        return { html: '', isBigOp: false };
      }
      if (st.src[st.pos] === '\\') {
        const d = readCmd(st);
        const sym = d === '{' || d === '}' ? d : d === '|' ? '‖' : (SYMBOLS[d] ?? d);
        return { html: `<span class="xpp-math-delim">${escapeHtml(sym)}</span>`, isBigOp: false };
      }
      const d = st.src[st.pos];
      st.pos += 1;
      return { html: `<span class="xpp-math-delim">${escapeHtml(d)}</span>`, isBigOp: false };
    }

    if (cmd === 'begin') {
      const envName = readGroup(st).trim();
      const body = readEnvBody(st, envName);
      return { html: renderMatrixHtml(envName, body), isBigOp: false };
    }

    if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') {
      const num = readGroup(st);
      const den = readGroup(st);
      return {
        html:
          `<span class="xpp-math-frac">` +
          `<span class="xpp-math-frac-num">${renderSequence(num)}</span>` +
          `<span class="xpp-math-frac-den">${renderSequence(den)}</span>` +
          `</span>`,
        isBigOp: false,
      };
    }

    if (cmd === 'sqrt') {
      skipWs(st);
      let deg = '';
      if (st.src[st.pos] === '[') {
        deg = readGroup(st, '[', ']');
      }
      const rad = readGroup(st);
      const degHtml = deg ? `<sup class="xpp-math-root-deg">${renderSequence(deg)}</sup>` : '';
      return {
        html:
          `<span class="xpp-math-sqrt">${degHtml}` +
          `<span aria-hidden="true">√</span>` +
          `<span class="xpp-math-sqrt-body">${renderSequence(rad)}</span>` +
          `</span>`,
        isBigOp: false,
      };
    }

    if (cmd === 'text' || cmd === 'textrm' || cmd === 'mbox') {
      return {
        html: `<span class="xpp-math-text">${escapeHtml(readGroup(st))}</span>`,
        isBigOp: false,
      };
    }
    if (cmd === 'mathbf' || cmd === 'boldsymbol' || cmd === 'bm') {
      return {
        html: `<strong class="xpp-math-bf">${renderSequence(readGroup(st))}</strong>`,
        isBigOp: false,
      };
    }
    if (cmd === 'mathrm') {
      return {
        html: `<span class="xpp-math-rm">${renderSequence(readGroup(st))}</span>`,
        isBigOp: false,
      };
    }
    if (cmd === 'mathbb') {
      const mapped = [...readGroup(st)].map((c) => BLACKBOARD[c] ?? c).join('');
      return { html: `<span class="xpp-math-bb">${escapeHtml(mapped)}</span>`, isBigOp: false };
    }
    if (cmd === 'mathcal') {
      return {
        html: `<span class="xpp-math-cal">${escapeHtml(readGroup(st))}</span>`,
        isBigOp: false,
      };
    }
    if (cmd === 'vec' || cmd === 'hat' || cmd === 'bar' || cmd === 'overline' || cmd === 'tilde') {
      const inner = renderSequence(readGroup(st));
      if (cmd === 'bar' || cmd === 'overline') {
        return { html: `<span class="xpp-math-overline">${inner}</span>`, isBigOp: false };
      }
      const mark = cmd === 'vec' ? '→' : cmd === 'tilde' ? '̃' : '̂';
      return {
        html: `<span class="xpp-math-accent"><span class="xpp-math-accent-mark" aria-hidden="true">${mark}</span><span>${inner}</span></span>`,
        isBigOp: false,
      };
    }

    const bigOp = BIG_OPS[cmd];
    if (bigOp) {
      const cls = bigOp.isText ? 'xpp-math-fn' : 'xpp-math-bigop-glyph';
      return {
        html: `<span class="${cls}">${escapeHtml(bigOp.glyph)}</span>`,
        isBigOp: true,
      };
    }

    if (FUNCTIONS.has(cmd)) {
      return { html: `<span class="xpp-math-fn">${escapeHtml(cmd)}</span>`, isBigOp: false };
    }

    const sym = SYMBOLS[cmd];
    if (sym) {
      return { html: `<span class="xpp-math-sym">${escapeHtml(sym)}</span>`, isBigOp: false };
    }

    return { html: `<span class="xpp-math-fn">${escapeHtml(cmd)}</span>`, isBigOp: false };
  }

  if (/[0-9]/u.test(ch)) {
    const start = st.pos;
    while (st.pos < st.src.length && /[0-9.]/u.test(st.src[st.pos])) st.pos += 1;
    return {
      html: `<span class="xpp-math-num">${escapeHtml(st.src.slice(start, st.pos))}</span>`,
      isBigOp: false,
    };
  }

  if (/[A-Za-z]/u.test(ch)) {
    st.pos += 1;
    return { html: `<var class="xpp-math-var">${escapeHtml(ch)}</var>`, isBigOp: false };
  }

  st.pos += 1;
  if (ch === '-') return { html: '<span class="xpp-math-op">−</span>', isBigOp: false };
  if (ch === '+' || ch === '=' || ch === '<' || ch === '>') {
    return { html: `<span class="xpp-math-op">${escapeHtml(ch)}</span>`, isBigOp: false };
  }
  if (ch === '\'') return { html: '<span class="xpp-math-op">′</span>', isBigOp: false };
  return { html: `<span>${escapeHtml(ch)}</span>`, isBigOp: false };
}

function renderSequence(expr: string): string {
  const st: ParserState = { src: expr.trim(), pos: 0 };
  const parts: string[] = [];

  while (st.pos < st.src.length) {
    skipWs(st);
    if (st.pos >= st.src.length) break;

    if (st.src[st.pos] === '^' || st.src[st.pos] === '_') {
      const kind = st.src[st.pos];
      st.pos += 1;
      const body = renderSequence(readGroup(st));
      parts.push(
        kind === '^'
          ? `<sup class="xpp-math-sup">${body}</sup>`
          : `<sub class="xpp-math-sub">${body}</sub>`,
      );
      continue;
    }

    const atom = renderAtom(st);
    if (!atom.html) continue;

    let sub: string | null = null;
    let sup: string | null = null;
    while (st.pos < st.src.length) {
      skipWs(st);
      if (st.src[st.pos] === '_' && sub === null) {
        st.pos += 1;
        sub = renderSequence(readGroup(st));
      } else if (st.src[st.pos] === '^' && sup === null) {
        st.pos += 1;
        sup = renderSequence(readGroup(st));
      } else {
        break;
      }
    }

    if (atom.isBigOp && (sub || sup)) {
      parts.push(
        `<span class="xpp-math-bigop">` +
          (sup ? `<span class="xpp-math-bigop-top">${sup}</span>` : '') +
          atom.html +
          (sub ? `<span class="xpp-math-bigop-bot">${sub}</span>` : '') +
          `</span>`,
      );
    } else if (sub && sup) {
      parts.push(
        `${atom.html}<span class="xpp-math-subsup"><sup class="xpp-math-sup">${sup}</sup><sub class="xpp-math-sub">${sub}</sub></span>`,
      );
    } else if (sup) {
      parts.push(`${atom.html}<sup class="xpp-math-sup">${sup}</sup>`);
    } else if (sub) {
      parts.push(`${atom.html}<sub class="xpp-math-sub">${sub}</sub>`);
    } else {
      parts.push(atom.html);
    }
  }

  return parts.join('');
}

/**
 * Strips outer `$...$` or `$$...$$` delimiters if the user included them.
 */
export function stripMathDelimiters(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('$$') && trimmed.endsWith('$$') && trimmed.length >= 4) {
    return trimmed.slice(2, -2).trim();
  }
  if (trimmed.startsWith('$') && trimmed.endsWith('$') && trimmed.length >= 2) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

/**
 * Renders a LaTeX math expression (with or without `$...$` delimiters) to clean HTML.
 */
export function renderLatexToHtml(rawLatex: string): string {
  const expr = stripMathDelimiters(rawLatex);
  if (!expr) return '';
  return `<span class="xpp-math">${renderSequence(expr)}</span>`;
}

/**
 * Renders prose that may contain inline `$...$` LaTeX equations cleanly to HTML.
 */
export function renderInlineLatexText(text: string): string {
  const parts: string[] = [];
  const regex = /\$([^$]+)\$/gu;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push(escapeHtml(text.slice(lastIdx, match.index)));
    }
    parts.push(renderLatexToHtml(match[1]));
    lastIdx = match.index + match[0].length;
  }

  if (lastIdx < text.length) {
    parts.push(escapeHtml(text.slice(lastIdx)));
  }

  return parts.join('').replace(/\n/gu, '<br />');
}

/**
 * Converts LaTeX math into clean Unicode text for standalone SVG `<text>` & Canvas export.
 */
export function latexToUnicode(rawLatex: string): string {
  const replaceMacros = (input: string): string =>
    input.replace(/\\([A-Za-z]+)/gu, (full, cmd: string) => {
      if (BIG_OPS[cmd]) return BIG_OPS[cmd].glyph;
      if (SYMBOLS[cmd]) return SYMBOLS[cmd];
      if (FUNCTIONS.has(cmd)) return cmd;
      return full;
    });

  let text = stripMathDelimiters(rawLatex);
  text = text.replace(/\\left|\\right/gu, '');
  text = replaceMacros(text);
  text = text.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/gu, '($1)/($2)');
  text = text.replace(/\\sqrt\{([^{}]+)\}/gu, '√($1)');
  text = text.replace(/\\mathbb\{([^{}]+)\}/gu, (_, chars: string) =>
    [...chars].map((c) => BLACKBOARD[c] ?? c).join(''),
  );
  text = text.replace(/\\(?:mathbf|mathrm|text|textrm|mathcal)\{([^{}]+)\}/gu, '$1');
  text = text.replace(/\\(?:vec|hat|bar|overline)\{([^{}]+)\}/gu, '$1');
  text = replaceMacros(text);
  text = text.replace(/\\([A-Za-z]+)/gu, '$1');
  text = text.replace(/[{}]/gu, '').replace(/\s+/gu, ' ').trim();
  return text;
}
