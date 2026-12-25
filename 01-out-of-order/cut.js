/* Pure logic about an order of chapters: joins, moves, the insertion timeline, the bench's opinion. */
(function () {
  'use strict';
  const OOO = (window.OOO = window.OOO || {});
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

  /* A join holds when the second chapter is the very next thing to happen after the first. */
  const holds = (a, b) => OOO.STORY.indexOf(b) === OOO.STORY.indexOf(a) + 1;
  const joins = (order) => order.slice(1).filter((c, i) => holds(order[i], c)).length;

  /* Fewest strips to lift to turn `from` into `to`: everything outside the longest run already in order. */
  function movers(from, to) {
    const seq = to.map((c) => from.indexOf(c));
    const best = seq.map(() => 1), prev = seq.map(() => -1);
    let end = 0;
    seq.forEach((x, i) => {
      for (let j = 0; j < i; j++) if (seq[j] < x && best[j] + 1 > best[i]) { best[i] = best[j] + 1; prev[i] = j; }
      if (best[i] > best[end]) end = i;
    });
    const keep = new Set();
    for (let i = end; i >= 0; i = prev[i]) keep.add(to[i]);
    return to.filter((c) => !keep.has(c));
  }

  function move(order, chapter, toIndex) {
    const next = order.filter((c) => c !== chapter);
    next.splice(Math.max(0, Math.min(order.length - 1, toIndex)), 0, chapter);
    return next;
  }

  /* The block fills slot 0, then slot 1, and so on. steps[k] is the row after slot k is right;
     fetch[k] says who came and how many slots they crossed. */
  function insertion(from, to) {
    const steps = [], fetch = [];
    let row = from.slice();
    to.forEach((c, k) => {
      const at = row.indexOf(c);
      fetch.push({ chapter: c, distance: at - k });
      row = move(row, c, k);
      steps.push(row);
    });
    return { from: from.slice(), to: to.slice(), steps, fetch };
  }

  const letters = (order) => order.map((c) => OOO.chapter(c).letter).join('');
  const WORDS = {
    TUDOR: 'The tails now spell TUDOR. Wrong period, wrong country.',
    FRODO: 'The tails now spell FRODO. He needed more than one film as well.',
    OUTDOOR: 'The tails now spell OUTDOOR. That would be most of Volume 2.',
    FOOT: 'The tails now spell FOOT. With this director it was only a matter of time.',
    DUET: 'The tails now spell DUET. Elle and I, presumably.',
    FOUR: 'The tails now spell FOUR. There are ten.',
  };
  const NAMES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
  const byTitle = () => OOO.chapters.slice().sort((a, b) => (a.title.replace(/^The /, '') < b.title.replace(/^The /, '') ? -1 : 1)).map((c) => c.n);
  const byFullTitle = () => OOO.chapters.slice().sort((a, b) => (a.title < b.title ? -1 : 1)).map((c) => c.n);

  const FIRST_LIFT = {
    1: 'One is no longer first. By our reading it never was.',
    2: 'You have moved a four-year coma with one finger.',
    3: 'You moved the only chapter that is drawn. By our reading it is also the oldest, if that helps.',
    4: 'You have disturbed one of the two joins that already ran straight. Good instinct.',
    5: 'You have moved the big fight. It went quietly.',
    6: 'You have moved the wedding. Nobody was going to enjoy it anyway.',
    7: 'You moved the grave. She was using it.',
    8: 'You have moved the teacher. He will have noticed, and he will have views.',
    9: 'Nine was already where it happened. Now it is not.',
    10: 'You have moved the ending. That is usually the last thing to go.',
  };

  /* Checked in order; the first that fits and was not just said wins. ctx: { by, moves, moved, from } */
  const REMARKS = [
    { id: 'solved-block', when: (o, x) => x.story && x.by === 'block', say: () => 'In story order, by our reading. One, Three, Six and Eight were the whole trick; the rest only shuffled along. It all makes sense now, which is what is wrong with it.' },
    { id: 'solved-minimal', when: (o, x) => x.story && x.moves <= 4, say: () => 'Story order, by our reading, in four moves. That is the minimum. The bench would like its job back.' },
    { id: 'solved', when: (o, x) => x.story, say: (o, x) => `Story order, by our reading, in ${x.moves} moves. Four would have done it. Nobody is counting.` },
    { id: 'released-first', when: (o, x) => x.film && x.by === 'start', say: () => 'As released, two joins in nine run straight on, by our reading. Audiences coped.' },
    { id: 'released', when: (o, x) => x.film, say: () => 'Back to Sally Menke\u2019s cut. She did know what she was doing.' },
    { id: 'volumes', when: (o) => same(o, [6, 7, 8, 9, 10, 1, 2, 3, 4, 5]), say: () => 'You have released Volume 2 first. It opens with the explanation and closes on a cliffhanger. Somebody will pay for that.' },
    { id: 'backwards', when: (o) => same(o, OOO.FILM.slice().reverse()), say: () => 'Exactly backwards. Bill gets better, four years go by, and it ends with two women putting a living room back together.' },
    { id: 'story-backwards', when: (o) => same(o, OOO.STORY.slice().reverse()), say: () => 'Story order, by our reading, run in reverse. Every join is wrong by the same amount, which takes discipline.' },
    { id: 'alphabet', when: (o) => same(o, byTitle()) || same(o, byFullTitle()), say: () => 'Alphabetical by title. The deadliest librarian in the world.' },
    { id: 'parity', when: (o) => same(o, [1, 3, 5, 7, 9, 2, 4, 6, 8, 10]) || same(o, [2, 4, 6, 8, 10, 1, 3, 5, 7, 9]), say: () => 'Odd on one side, even on the other. That is not a cut, that is filing.' },
    { id: 'word', when: (o) => Object.keys(WORDS).some((w) => letters(o).includes(w)), say: (o) => WORDS[Object.keys(WORDS).find((w) => letters(o).includes(w))] },
    { id: 'one-left', when: (o, x) => x.left === 1, say: () => 'One chapter is in the wrong place. We could say which, but you have come this far without us.' },
    { id: 'ending-first', when: (o) => o[0] === 10, say: () => 'You open with the ending. Nine chapters remain to explain who that was.' },
    { id: 'sword-late', when: (o, x) => (x.moved === 4 || x.moved === 5) && o.indexOf(5) < o.indexOf(4), say: () => 'She now fights all of chapter five and picks up the sword afterwards. Bold.' },
    { id: 'bill-early', when: (o, x) => (x.moved === 9 || x.moved === 10) && o.indexOf(10) < o.indexOf(9), say: () => 'Bill is finished and Elle is still on her way over. Somebody should ring her.' },
    { id: 'buried-first', when: (o, x) => (x.moved === 7 || x.moved === 5) && o.indexOf(7) < o.indexOf(5), say: () => 'She climbs out of a grave and still makes the flight to Tokyo. Punctual.' },
    { id: 'first-lift', when: (o, x) => x.moves === 1 && x.moved, say: (o, x) => FIRST_LIFT[x.moved] },
    { id: 'two-left', when: (o, x) => x.left === 2, say: () => 'Two moves from story order, by our reading. People have been locked in cutting rooms for less.' },
    { id: 'none', when: (o, x) => x.joins === 0, say: () => 'Nine joins and not one of them holds. Even the films managed two.' },
    { id: 'origin-first', when: (o) => o[0] === 3, say: () => 'It begins where the story begins, by our reading. After that you followed your heart.' },
    { id: 'coma-first', when: (o) => o[0] === 2, say: () => 'You open on four years of sleep. The slow cinema people will come.' },
    { id: 'back-and-forth', when: (o, x) => x.moves > 12, say: (o, x) => `${x.moves} moves and ${x.joins === 1 ? 'one join' : x.joins + ' joins'} to show for it. The films took months over this as well.` },
    { id: 'one', when: (o, x) => x.joins === 1, say: () => 'One join holds. The films had two, and they were doing it on purpose.' },
    { id: 'as-good', when: (o, x) => x.joins === 2, say: () => 'Two joins hold, the same as the films. Theirs came with a soundtrack.' },
    { id: 'better', when: (o, x) => x.joins >= 5, say: (o, x) => `${NAMES[x.joins]} joins hold. It is getting easier to follow and harder to care.` },
    { id: 'some', when: () => true, say: (o, x) => `${NAMES[x.joins] || 'No'} joins hold. A test audience would call it fine and mean it.` },
    { id: 'shrug', when: () => true, say: (o, x) => `Still ${x.left} moves from story order, by our reading. The strips do not mind.` },
  ];

  let last = '';
  function remark(order, ctx) {
    const x = Object.assign({
      story: same(order, OOO.STORY), film: same(order, OOO.FILM),
      joins: joins(order), left: movers(order, OOO.STORY).length,
    }, ctx);
    const hit = REMARKS.find((r) => r.id !== last && r.when(order, x)) || REMARKS[REMARKS.length - 1];
    last = hit.id;
    return hit.say(order, x);
  }

  OOO.cut = { same, holds, joins, movers, move, insertion, letters, remark, NAMES };
})();
