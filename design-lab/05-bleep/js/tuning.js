/* Every number you might want to argue about. Times in ms, angles in degrees, stretch in percent. */
window.Bleep = {
  tuning: {
    pressed: 62,        // Archivo's width axis under a bar

    hold: { base: 650, perLetter: 9, min: 800, max: 1500 },  // longer bars are heavier
    minLift: 130,       // a tap still shows a glimpse

    openAngle: 82,      // held up by hand
    parkAngle: 85.5,    // held up by the word
    liftSpring: 1150, liftDamp: 52,
    gravity: 7200,      // deg/s2 when dropped
    bounce: 0.24,
    squashFrom: 64,     // the falling bar meets the word at this angle

    popVelocity: 420,   // the word overshoots as it gets free
    popSpring: 900, popDamp: 34,

    beat: 620,          // silence after the last bar
    gather: 560,        // bars leave their lines and stack up in front of the page
    rewind: { base: 650, perPx: 0.13, max: 1500, after: 330 },
    hang: 420,
    wallScale: 1.5,     // the wall may come this much closer than life size to fill the screen
    dropGravity: 6800,  // px/s2
    dropSpread: 180,
    dropTilt: 5,
    afterDrop: 420,     // before the pet name grows
    grow: 760,
    capitalAt: 0.22,

    bleepHz: 1000,
    bleepLevel: 0.055,
    bleepFor: { base: 160, perLetter: 24, max: 1300 },   // as long as the words would take to say
    readLine: 0.46,     // where on the screen a reader's eye is, for bleeps while scrolling
    readSpeed: 1500     // px/s; faster than this is skimming
  }
};
