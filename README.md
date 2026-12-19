# Being Good Explorer

[Open the Explorer](https://suyaji.github.io/being-good-demo/) and start with **Rise and settle**. Play the playlist, keep a recording you like, then try different recordings along the same path.

Being Good describes music by how it sounds. Every recording gets three scores from 1 to 5, for Rhythm, Texture, and Pitch (RTP), which place it in a shared space. Recordings that sit near each other share those qualities, so a playlist that moves through the space changes gradually from one track to the next.

## What you can do

- **Playlist Designer** : choose where a playlist begins (a mood, a recording, or anywhere) and how it moves (a preset shape, a path between two recordings, or a shape you draw). The Explorer picks recordings along that path. You can listen, keep or swap recordings, change the order, and save the playlist in your browser.
- **Explore** : browse the collection in 2D views or a 3D field, find nearby music, filter by mood and score, and look at the mood atlas.
- **How it works** : the three scores explained with examples from the collection, plus full credits for every recording.

The welcome screen and the Playlist Designer share a 3D view of the collection built with Three.js (`src/stage/`). Each recording sits at its Rhythm, Texture, and Pitch, with a shadow and stem so you can read its height. Your shape is drawn as a dashed line and the playlist as an orange line through the recordings it picked. During playback, the line fills in and pulses with the audio. If WebGL isn't available, the 2D view takes its place.

## The data

The recordings come from [ccMixter](https://ccmixter.org) and are credited by title, artist, source, and license in [`public/data/recordings.csv`](public/data/recordings.csv) and in the app. Their RTP scores were computed ahead of time by the original Being Good pipeline, and the Explorer works from those published values: filters, nearby music, and playlist generation all run in the browser. Playback uses 96 kbps MP3 copies of the analyzed files.

## Running it

Needs Node 24 and pnpm.

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm verify
pnpm test
pnpm build
```

`pnpm verify` checks the published dataset: the number of recordings, that every recording has one playback file, that moods and positions agree, and that nothing in `public/` points to private files. The GitHub Pages workflow runs it along with the tests and the build before each deploy.
