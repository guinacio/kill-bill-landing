/* The window of the booth: the form, the suggested questions and the one card on the desk.
   render() draws everything that depends on the language, always from `lang`. Nothing here moves the focus. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const { prompts } = window.SEAM_CARDS;
  const SUGGESTED = 4;          // small pages show the first two, see the style sheet
  const DWELL_MS = 4000;        // when questions queue up, an answer stays on the desk at least this long
  const SAY = {
    en: { hello: 'Evening. The lamp is cooling, so you have fifteen minutes of me. Ask about the films. If you ask about Hattori Hanzo, sit down first.', who: 'is in the booth. Ask her about the two films, in English or', other: 'em português', ask: 'Ask', hint: 'Who is Pai Mei?', question: 'Your question', suggested: 'Suggested questions', cards: 'From the card file', live: 'Live from the booth', wait: 'She is looking.', next: 'Next:' },
    pt: { hello: 'Boa noite. A lâmpada está esfriando, então você tem quinze minutos comigo. Pergunte sobre os filmes. Se for sobre Hattori Hanzo, sente-se antes.', who: 'está na cabine. Pergunte sobre os dois filmes, em português ou', other: 'in English', ask: 'Pergunte', hint: 'Quem é Pai Mei?', question: 'Sua pergunta', suggested: 'Perguntas sugeridas', cards: 'Do fichário', live: 'Ao vivo da cabine', wait: 'Ela está procurando.', next: 'A seguir:' },
  };
  const history = [], queue = [], used = new Set();      // questions already put, not suggested again until the list runs dry
  let lang = 'en', now = null, source = null;      // now: the question she is on; source: 'cards' or 'live', where the answer on the desk came from

  // the buttons stay and their words change, so a visitor's focus is never lost or moved
  const suggestions = Array.from({ length: SUGGESTED }, () => {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button'; b.addEventListener('click', (e) => { if (e.detail > 1) return; put(b.textContent); });
    li.append(b); $('prompts').append(li); return b;
  });

  function render() {
    const say = SAY[lang], spare = () => prompts[lang].filter((q) => !used.has(q));
    if (spare().length < SUGGESTED) prompts[lang].forEach((q) => used.delete(q));
    const pool = spare();
    suggestions.forEach((b, i) => { b.textContent = pool[i]; });
    $('prompts').lang = $('ask').lang = $('booth-who').lang = lang;
    $('prompts').setAttribute('aria-label', say.suggested);
    $('question').placeholder = say.hint; $('question-label').textContent = say.question; $('send').textContent = say.ask;
    $('who-line').textContent = say.who; $('other-language').textContent = say.other; $('other-language').lang = lang === 'en' ? 'pt' : 'en';
    if (now === null && !history.length) { $('card-a').textContent = say.hello; $('card').lang = lang; }
    note();
  }
  // the small line under the answer: what is coming, or where this came from
  function note() {
    const say = SAY[$('card').lang || 'en'];
    $('card-src').textContent = queue.length ? `${say.next} ${queue[0]}` : source ? say[source] : '';
  }
  // on the smallest pages the slip itself scrolls: turn it to the answer
  function face() { const s = $('slip'); if (s.scrollHeight > s.clientHeight + 1) s.scrollTop = $('card').offsetTop - 10; }
  function reach() { const c = $('card'); c.scrollHeight > c.clientHeight + 1 ? c.setAttribute('tabindex', '0') : c.removeAttribute('tabindex'); }

  /* One card, so one question at a time. A question sent while she is busy waits its turn; it is never dropped. */
  function put(question) {
    const q = question.trim();
    if (!q || q === (queue.length ? queue[queue.length - 1] : now)) return;      // the same thing twice is a double click
    used.add(q); queue.push(q);
    if (now === null) work(); else render();
  }
  async function work() {
    let read = null;                                  // the reader's time with the last answer
    while (queue.length) {
      const q = now = queue[0], card = $('card');
      const reply = window.ask(q, history);
      if (read) await read;
      queue.shift();
      lang = window.boothLanguage(q, history);
      $('slip').classList.add('asked');
      $('card-q').textContent = q; card.lang = lang; render();
      const wait = setTimeout(() => { source = null; $('card-a').textContent = SAY[lang].wait; note(); }, 40);      // the card file answers before this
      const { text, live } = await reply;
      clearTimeout(wait);
      history.push({ question: q, text });
      source = live ? 'live' : 'cards';
      $('card-a').textContent = text; note();
      card.classList.toggle('is-live', live); card.scrollTop = 0; reach(); face();
      read = new Promise((done) => setTimeout(done, DWELL_MS));
    }
    now = null;
  }

  $('ask').addEventListener('submit', (e) => { e.preventDefault(); const i = $('question'); put(i.value); i.value = ''; });
  // the suggestions switch language; she answers in whichever language you use
  $('other-language').addEventListener('click', () => { lang = lang === 'en' ? 'pt' : 'en'; render(); });
  new ResizeObserver(reach).observe($('card'));
  source = 'cards'; render();
})();
