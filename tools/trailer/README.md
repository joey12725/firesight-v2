# The trailer

A 90-second film rendered frame by frame from this folder. Every chart, line and number in it is real engine
output for the demo households; the one exception is the "one single line" chart, which illustrates a typical calculator.

| File | What it does |
|---|---|
| `src/main.js` | The timeline: every scene and every on-screen line, cut to the song's 90 BPM grid (`src/time.js`) |
| `src/ball.js`, `futures.js`, `shatter.js`, `panels.js`, `post.js` | Crystal ball, simulated lives, glass, app footage and settings corridor, bloom |
| `tts.py`, `fit.py`, `mix.py` | The voiceover script (ElevenLabs v4), the chosen takes and their timings, and the mix with the song |
| `capture.mjs`, `shots.py` | Film the real app's charts into `data/cap`, and index the footage |
| `paths.py`, `params.py` | Pull 3,000 simulated lives and the list of settings from the engine |
| `render.mjs` | `still <times> <dir>` for PNG stills, `frames <from> <to> <fps> <dir> <browsers>` for the film |

The song, the voice files, the footage and the finished video are not in the repository.

```bash
npm install
node capture.mjs data/cap && python3 shots.py data/cap        # with the web app's preview on :4173
node render.mjs frames 0 90 30 out 4
ffmpeg -framerate 30 -i out/f%05d.jpg -i mixn.wav -c:v libx264 -crf 16 -pix_fmt yuv420p -c:a aac -b:a 320k -shortest trailer.mp4
```
