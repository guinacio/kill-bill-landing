/* The window of the booth: the form, the suggested questions and the one card on the desk. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const { prompts } = window.SEAM_CARDS, phone = matchMedia('(max-width: 699px)');
  const SAY = {
    en: { ask: 'Ask', hint: 'Who is Pai Mei?', cards: 'From the card file', live: 'Live from the booth', wait: 'She is looking.' },
    pt: { ask: 'Pergunte', hint: 'Quem é Pai Mei?', cards: 'Do fichário', live: 'Ao vivo da cabine', wait: 'Ela está procurando.' },
  };
  const history = [];
  let lang = 'en', used = new Set(), busy = false;

  function suggest() {
    const PER_ROW = phone.matches ? 2 : 4;
    const pool = prompts[lang].map((q, i) => [q, i]).filter(([, i]) => !used.has(i));
    if (pool.length < PER_ROW) { used = new Set(); return suggest(); }
    const items = pool.slice(0, PER_ROW).map(([q, i]) => button(q, () => { used.add(i); put(q); }));
    $('prompts').replaceChildren(...items);
    $('prompts').lang = lang; $('question').placeholder = SAY[lang].hint; $('send').textContent = SAY[lang].ask; $('ask').lang = lang;
  }
  function button(text, act) {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button'; b.textContent = text; b.addEventListener('click', act); li.append(b); return li;
  }

  async function put(question) {
    const q = question.trim();
    if (!q || busy) return;
    busy = true;
    lang = window.boothLanguage(q, history);
    const card = $('card'), wait = setTimeout(() => { $('card-a').textContent = SAY[lang].wait; $('card-src').textContent = ''; }, 250);
    $('slip').classList.add('asked');
    $('card-q').textContent = q; card.lang = lang;
    const { text, live } = await window.ask(q, history);
    clearTimeout(wait);
    history.push({ question: q, text });
    $('card-a').textContent = text;
    $('card-src').textContent = live ? SAY[lang].live : SAY[lang].cards;
    card.classList.toggle('is-live', live); card.scrollTop = 0;
    card.scrollHeight > card.clientHeight + 1 ? card.setAttribute('tabindex', '0') : card.removeAttribute('tabindex');
    const hadFocus = $('prompts').contains(document.activeElement);
    suggest();
    if (hadFocus) $('prompts').querySelector('button').focus({ preventScroll: true });
    busy = false;
  }

  $('ask').addEventListener('submit', (e) => { e.preventDefault(); const i = $('question'); put(i.value); i.value = ''; });
  // the suggestions switch language; she answers in whichever language you use
  $('other-language').addEventListener('click', (e) => {
    lang = lang === 'en' ? 'pt' : 'en'; used = new Set(); suggest();
    e.target.textContent = lang === 'pt' ? 'back in English' : 'em português'; e.target.lang = lang === 'pt' ? 'en' : 'pt';
  });
  suggest();
})();
