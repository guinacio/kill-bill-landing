# Sound for the gallery and its five designs

Two original music loops and five short effects, synthesised by `score.cjs`. No film audio, soundtrack, samples or borrowed melodies.

| File | Used for |
| --- | --- |
| `paper-and-steel.ogg` | Music on the gallery, Out of Order, One Cut and Bleep |
| `long-horizon.ogg` | Music on The Seam and Five Steps |
| `splice.ogg` | A block pulled on Out of Order |
| `slice.ogg` | A cut on One Cut |
| `turn.ogg` | A turn on The Seam |
| `stamp.ogg` | A step on Five Steps |
| `uncover.ogg` | A line uncovered on Bleep |

Turning sound on also plays the page's own effect once, as a confirmation (`splice.ogg` on the gallery).

## How it behaves

`cinema.js` plays these files. Sound is off until the visitor turns it on, no audio file is fetched or played before then, and the choice is remembered in the browser. A remembered "on" starts with the visitor's first gesture, because browsers block audio until there is one. Audio stops while the page is hidden.

Each page draws its own control in its own markup and style: a button with `data-sound="all"` (or `"music"` / `"effects"`), with an optional `data-sound-word` element inside it that reads "off" or "on". The button ships with `hidden` and the script reveals it, so a page without scripts shows no dead control. The effects setting also drives the pulse on Five Steps and the tone on Bleep, through the `kb-sound` event.

## Regenerating

```
node design-lab/cinematic/score.cjs path/to/output
ffmpeg -i path/to/output/NAME.wav -c:a libopus -b:a 64k design-lab/cinematic/NAME.ogg
```
