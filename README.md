# Being Good Explorer

[Open the Explorer](https://suyaji.github.io/being-good-demo/) and start with **Rise and settle**. Play the playlist, keep a recording you like, then try different recordings along the same path.

Being Good describes music by how it sounds. Every recording gets three scores from 1 to 5, for Rhythm, Texture, and Pitch (RTP), which place it in a shared space. Recordings that sit near each other share those qualities, so a playlist that moves through the space changes gradually from one track to the next.

## What you can do

- **Playlist Designer** : choose where a playlist begins (a mood, a recording, or anywhere) and how it moves (a preset shape, a path between two recordings, or a shape you draw). The Explorer picks recordings along that path. You can listen, keep or swap recordings, change the order, and save the playlist in your browser.
- **Explore** : browse the collection in 2D views or a 3D field. One click on a recording plays it. Find nearby music, filter by mood and score, and look at the mood atlas. A recording's card shows its title, artist, source, three scores and mood, and can be opened up to show what the engine heard in it.
- **How it works** : the three scores explained with examples from the collection, plus full credits for every recording.

The welcome screen and the Playlist Designer share a 3D view of the collection built with Three.js (`src/stage/`). Each recording sits at its Rhythm, Texture, and Pitch, with a shadow and stem so you can read its height. Your shape is drawn as a dashed line and the playlist as an orange line through the recordings it picked. During playback, the line fills in. If WebGL isn't available, the 2D view takes its place.

## The data

The 501 recordings come from [ccMixter](https://ccmixter.org) and the [Internet Archive](https://archive.org/details/netlabels), and are credited by title, artist, source, and license in [`public/data/recordings.csv`](public/data/recordings.csv) and in the app. Their RTP scores were computed ahead of time by the Being Good engine, and the Explorer works from those published values: filters, nearby music, and playlist generation all run in the browser. The engine itself is not part of this repository.

Recordings from the Internet Archive play from the Archive's own address. Recordings from ccMixter play from 96 kbps MP3 copies of the analyzed files, stored in `public/audio`. The waveform in the player is drawn from a loudness outline saved for each recording in `public/data/outlines`, so nothing is decoded in the browser.

The earlier version of this Explorer, with 141 recordings scored by the original pipeline, is kept at the tag [`v1`](https://github.com/SUYAJI/being-good-demo/tree/v1).

## Running it

Needs Node 24 and pnpm.

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm verify
pnpm test
pnpm build
```

`pnpm verify` checks the published dataset: the number of recordings, that every recording has a source address or a stored copy to play from and a saved outline, that moods and positions agree, and that nothing in `public/` points to private files. The GitHub Pages workflow runs it along with the tests and the build before each deploy.
