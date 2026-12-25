/* The ten chapters. Notes live in index.html, where they can be read without this file. */
(function () {
  'use strict';
  const OOO = (window.OOO = window.OOO || {});

  OOO.FILM = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  /* By our reading of the plots; several chapters hold more than one time. */
  OOO.STORY = [3, 8, 6, 2, 4, 5, 1, 7, 9, 10];

  /* In story order the tails spell the title. In film order they spell ROOFOTDUER. */
  const TITLE = 'OUTOFORDER';

  /* `code` is printed between the perforations, one word to a gap, foot upwards. */
  const chapters = [
    { n: 1, title: '2', tail: 'Y', code: ['VOL 1', 'CH 1', '10 OCT', '2003', 'NO. 2', 'BEFORE', 'NO. 1'] },
    { n: 2, title: 'The Blood-Splattered Bride', tail: 'S', code: ['VOL 1', 'CH 2', 'FOUR', 'YEARS', 'PASS', '111', 'MIN'] },
    { n: 3, title: 'The Origin of O-Ren', tail: 'Y', code: ['VOL 1', 'CH 3', 'DRAWN', 'PROD.', 'I.G', 'K. NAKA', 'ZAWA'] },
    { n: 4, title: 'The Man from Okinawa', tail: 'S', code: ['VOL 1', 'CH 4', 'WRITER', 'DIR.', 'Q. TARA', 'NTINO', '2003'] },
    { n: 5, title: 'Showdown at House of Blue Leaves', tail: 'Y', code: ['VOL 1', 'CH 5', 'FIGHTS', 'YUEN', 'WOO-', 'PING', 'SCORE', 'RZA'] },
    { n: 6, title: 'Massacre at Two Pines', tail: 'Y', code: ['VOL 2', 'CH 6', '16 APR', '2004', 'PHOTO', 'R. RICH', 'ARDSON'] },
    { n: 7, title: 'The Lonely Grave of Paula Schultz', tail: 'Y', code: ['VOL 2', 'CH 7', 'SCORE', 'RZA', 'R. ROD', 'RIGUEZ', '2004'] },
    { n: 8, title: 'The Cruel Tutelage of Pai Mei', tail: 'Y', code: ['VOL 2', 'CH 8', 'GORDON', 'LIU', 'TWICE', '137', 'MIN'] },
    { n: 9, title: 'Elle and I', tail: 'Y', code: ['VOL 2', 'CH 9', 'CUT BY', 'SALLY', 'MENKE', '2004'] },
    { n: 10, title: 'Face to Face', tail: 'Y', code: ['VOL 2', 'LAST', 'CH.', 'UMA', 'THURMAN', '2004'] },
  ];
  chapters.forEach((c) => {
    c.letter = TITLE[OOO.STORY.indexOf(c.n)];
    c.storyAt = OOO.STORY.indexOf(c.n);
    c.filmAt = c.n - 1;
  });
  OOO.chapters = chapters;
  OOO.chapter = (n) => chapters[n - 1];

  /* How each strip was put down before anybody squared it up: foot offset (share of the glass),
     tilt in degrees, sideways drift (share of a slot), bow (share of a slot). Tuned by eye. */
  OOO.LOOSE = {
    1: { v: 0.035, r: -1.5, u: 0.06, bow: 0.1 },
    2: { v: -0.17, r: 1.1, u: 0.02, bow: -0.09 },
    3: { v: 0.075, r: -2.3, u: 0.05, bow: 0.13 },
    4: { v: -0.075, r: 0.5, u: 0, bow: 0 },
    5: { v: -0.075, r: 0.5, u: 0, bow: 0 },
    6: { v: 0.06, r: 2.1, u: 0.03, bow: -0.14 },
    7: { v: -0.24, r: -1.2, u: -0.03, bow: 0.1 },
    8: { v: 0.02, r: 1.7, u: 0.06, bow: 0.12 },
    9: { v: -0.12, r: -0.7, u: 0, bow: 0 },
    10: { v: -0.12, r: -0.7, u: 0, bow: 0 },
  };
})();
