/* Turns the honest HTML into set lines.
   Line breaks are decided once, with every word at its natural width, and then frozen. A word under a bar
   is narrower than the room kept for it, so letting it out moves the rest of its own line and nothing else. */
(function (B) {
  'use strict';

  /* -> { el, tokens: [{ text, space, stay, bar, wrap }] }   space: a space comes before it; bar: a Bar; wrap: an element to clone around it */
  function parse(el, makeBar) {
    const tokens = [];
    let space = false;
    const add = (text, extra) => {
      for (const part of text.split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) { space = true; continue; }
        const before = tokens[tokens.length - 1];
        const token = Object.assign({ text: part, space: space && tokens.length > 0 }, extra);
        /* A comma that opens a bar never sits alone at a line end: it would make a bar one comma wide. */
        token.stay = !!(token.bar && before && before.bar === token.bar && /^[,.:;]$/.test(before.text));
        tokens.push(token);
        space = false;
      }
    };
    for (const node of Array.from(el.childNodes)) {
      if (node.nodeType === Node.TEXT_NODE) add(node.data);
      else if (node.matches('.cut')) add(node.textContent, { bar: makeBar(node.textContent, el) });
      else add(node.textContent, { wrap: node });
    }
    return { el, tokens };
  }

  const span = (cls, text) => {
    const s = document.createElement('span');
    if (cls) s.className = cls;
    if (text) s.textContent = text;
    return s;
  };

  function wrapped(token) {
    if (!token.wrap) return document.createTextNode(token.text);
    const w = token.wrap.cloneNode(false);
    w.textContent = token.text;
    return w;
  }

  function measureWrite(set) {
    set.el.classList.remove('is-set');
    set.el.classList.add('measuring');
    set.words = [];
    const out = document.createDocumentFragment();
    let word = null;
    for (const t of set.tokens) {
      if (!word || (t.space && !t.stay)) {
        if (word) out.append(' ');
        word = span('w');
        out.append(word);
        set.words.push({ el: word, tokens: [] });
      }
      if (t.stay) word.append('\u00a0');
      word.append(wrapped(t));
      set.words[set.words.length - 1].tokens.push(t);
    }
    set.el.replaceChildren(out);
  }

  function measureRead(set) {
    set.rows = [];
    let top = null;
    for (const w of set.words) {
      const y = w.el.offsetTop;
      if (top === null || Math.abs(y - top) > 4) { set.rows.push([]); top = y; }
      set.rows[set.rows.length - 1].push(...w.tokens);
    }
  }

  function compose(set) {
    const out = document.createDocumentFragment();
    set.rows.forEach((row, r) => {
      const line = span('line');
      let piece = null;
      row.forEach((t, i) => {
        const gap = t.space && i > 0;
        if (t.bar) {
          if (piece && piece.bar === t.bar) piece.word.append((gap ? ' ' : '') + t.text);
          else { if (gap) line.append(' '); piece = t.bar.addPiece(t.text, line); line.append(piece.el); }
        } else {
          if (gap) line.append(' ');
          line.append(wrapped(t));
          piece = null;
        }
      });
      if (r < set.rows.length - 1) line.append(span('eol', ' '));   // keeps words apart when the text is copied or read out
      out.append(line);
    });
    set.el.replaceChildren(out);
    set.el.classList.remove('measuring');
    set.el.classList.add('is-set');
  }

  B.transcript = {
    parse,
    layout(sets, bars) {
      sets.forEach(measureWrite);
      sets.forEach(measureRead);
      bars.forEach((b) => b.clearPieces());
      sets.forEach(compose);
      bars.forEach((b) => b.measureNatural());
      bars.forEach((b) => b.squash());
      bars.forEach((b) => b.measure());
      bars.forEach((b) => b.paint());
    },
    /* A number for every ruled line, blank ones included. */
    number(passes) {
      const counts = passes.map((p) => Math.floor(p.getBoundingClientRect().height / parseFloat(getComputedStyle(p).lineHeight) + 0.1));
      let n = 1;
      passes.forEach((p, i) => {
        let col = p.querySelector('.numbers');
        if (!col) { col = span('numbers'); col.setAttribute('aria-hidden', 'true'); p.prepend(col); }
        col.textContent = Array.from({ length: counts[i] }, () => n++).join('\n');
      });
    }
  };
})(window.Bleep);
