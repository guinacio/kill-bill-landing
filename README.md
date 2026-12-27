# Kill Bill, five ways

Five unofficial fan pages for Quentin Tarantino’s *Kill Bill: Volume 1* (2003) and *Volume 2* (2004). The same two films, read through five different gestures: rearrange, cut, turn, press, uncover.

The films were shot as one and released as two. Here they get five ways of taking them apart. All five live in one gallery, where you can go back and try the next.

**[Open the gallery](https://guinacio.github.io/kill-bill-landing/)** · [Run it locally](#run-it-locally) · [How it works](#how-it-works)

## Five ways

Each screenshot shows the page in use. The taller pictures are the phone versions.

| The page | Desktop | Phone |
| --- | :---: | :---: |
| **[01 · Out of Order](https://guinacio.github.io/kill-bill-landing/01-out-of-order/index.html)**<br>Ten chapters on an editor’s light table. Pull the splice and watch the film strips trade places, developing from negative to positive. Drag them into your own order; the bench counts the joins that agree with our reading of the story. | <img src="design-lab/shots/small/01-moment.webp" alt="Film strips crossing as the editor's bench develops the negatives" width="420"> | <img src="design-lab/shots/small/01-mobile.webp" alt="The editor's bench rearranged for a phone" width="121"> |
| **[02 · One Cut](https://guinacio.github.io/kill-bill-landing/02-one-cut/index.html)**<br>Draw a line through the giant yellow letters. The sheet falls open exactly along it. Five cuts take you through the editor, the censor, the studio and the cinemas behind the films; the sixth sheet is yours to save. | <img src="design-lab/shots/small/02-moment.webp" alt="Yellow paper split along a diagonal cut" width="420"> | <img src="design-lab/shots/small/02-mobile.webp" alt="One Cut's paper and typography on a phone" width="121"> |
| **[03 · The Seam](https://guinacio.github.io/kill-bill-landing/03-the-seam/index.html)**<br>Walk through a winter forest printed in indigo, then into a rust-coloured dry lake. The seam turns ninety degrees between the two volumes. Stop at intermission, watch the clock and ask the projectionist about Hattori Hanzo. | <img src="design-lab/shots/small/03-moment.webp" alt="A diagonal seam between two printed landscapes with the intermission clock" width="420"> | <img src="design-lab/shots/small/03-mobile.webp" alt="The Seam on a phone" width="121"> |
| **[04 · Five Steps](https://guinacio.github.io/kill-bill-landing/04-five-steps/index.html)**<br>Press the five points on a chart and watch its contours bend. Its pulse stops; you have five scrolls, swipes or key presses left to see the rest of the page. Then it offers to begin again. | <img src="design-lab/shots/small/04-moment.webp" alt="Five red points in a topographic chart with lettering beneath" width="420"> | <img src="design-lab/shots/small/04-mobile.webp" alt="Five Steps and its five points on a phone" width="121"> |
| **[05 · Bleep](https://guinacio.github.io/kill-bill-landing/05-bleep/index.html)**<br>Read a transcript with eighteen black bars. Hold each one to uncover the missing words, or lift them all. A story about revenge quietly changes into a story about a mother. | <img src="design-lab/shots/small/05-moment.webp" alt="Black censorship bars scattering across a yellow page" width="420"> | <img src="design-lab/shots/small/05-mobile.webp" alt="Bleep's yellow transcript and censor bars on a phone" width="121"> |

## Run it locally

The gallery needs only a browser. There is no build step, API key or package installation. With Python 3:

```sh
git clone https://github.com/guinacio/kill-bill-landing.git
cd kill-bill-landing/design-lab
python -m http.server 8123 --bind 127.0.0.1
```

Open **[127.0.0.1:8123](http://127.0.0.1:8123/)**, choose a row and try the gesture it describes.

Turn **Sound** on if you want to hear it. The browser remembers your choice across the gallery and its five pages. Music pauses when the page is hidden; browsers may require a click or key press before it can start.

## At the intermission

The Seam has its own projectionist: Ilda Quaresma, from an invented repertory cinema called The Quarter. Try asking her why the film was released in two parts, or who the real Hattori Hanzo was.

In an ordinary browser, she answers in English or Portuguese from a local, hand-written card file; no input is sent to a model. The page also has an optional, experimental adapter for a Claude artifact. It uses it only if the artifact provides the expected function, and falls back to the cards when it cannot get an answer. That live connection has not been verified.

## How it works

The gallery is five separate HTML, CSS and JavaScript pages. Each makes its gesture with different code, type and colours. Touch and keyboard controls are built into the pages; One Cut also has a button to cut without dragging, Five Steps gives you a way to read without pressing, and Bleep can lift the whole transcript at once.

| Path | What it holds |
| --- | --- |
| [design-lab/index.html](design-lab/index.html) | The five-row gallery |
| [01-out-of-order](design-lab/01-out-of-order/) | The film bench, chapter notes, splice and WebGL/Canvas renderers |
| [02-one-cut](design-lab/02-one-cut/) | Paper geometry, motion and the image made from your cuts |
| [03-the-seam](design-lab/03-the-seam/) | Printed landscapes, turning seam, intermission clock and projectionist |
| [04-five-steps](design-lab/04-five-steps/) | Contour field, pulse and five-step reading |
| [05-bleep](design-lab/05-bleep/) | Transcript, censorship bars and the release |
| [cinematic](design-lab/cinematic/) | Original music, effects, synthesis script and shared sound switch |
| [shots](design-lab/shots/) | Desktop, mobile and interaction screenshots |

[The direction notes](design-lab/DIRECTIONS.md) document the five ideas and the film references.

## Sound and pictures

The gallery and five pages have two original instrumental loops, *Paper and Steel* and *Long Horizon*, with short effects for their gestures. The pulse on Five Steps and the bleep on Bleep are synthesised in the page. No music or sound from the films is used. See [the audio notes](design-lab/cinematic/README.md) for how to regenerate the recordings.

The pictures, abstract illustrations, lettering and textures in the gallery were made for these pages. Typeface licences are in the individual `fonts/` folders.

## The earlier interface

The repository root still contains the original React / Vite project, a separate take on the films with character pages, the Crazy 88 interaction and a Gemini-powered Hanzo chat. It is not needed to run the gallery. Its optional AI integration puts a key in the browser, so do not publish a build with a private key.

---

An unofficial fan project by [guinacio](https://github.com/guinacio). *Kill Bill* belongs to its rights holders. This project is not affiliated with or endorsed by the filmmakers.
