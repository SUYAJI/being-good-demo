# Being Good Explorer

[Open the Explorer](https://suyaji.github.io/being-good-demo/) and choose **Enter with sound**. It takes you through six steps, from one recording to a playlist you can keep, in about three minutes.

Being Good describes music by how it sounds. Every recording gets three scores from 1 to 5, for Rhythm, Texture, and Pitch (RTP), which place it in a shared space. Recordings that sit near each other share those qualities, so a playlist that moves through the space changes gradually from one track to the next.

In the Explorer that space is a solid block, and every recording is a stone cut from it: the part of the block that is nearer to that recording than to any other. A recording's mood is read from where its stone sits.

## What you can do

- **One song** : meet a single recording. Its mood fills the screen, with its three scores shown on their scales, what the engine heard in it, and its credit. Move across the block and the song, the colour and the mood change together.
- **Three lessons** : learn Rhythm, Texture and Pitch by ear. Five recordings differ in one quality while the other two stay nearly the same. Press one, then another, and compare. Beside each score the lesson shows what the engine measured in that recording.
- **The whole block** : the block gathers around the recording you came with. Turn it and pick any stone: it opens to that stone, shows the recordings that share a quality with it, and says what small change in a score would give it the next mood. Each of the eight moods is a place you can go to. Switch from Simple to Full to pull the block apart, slice it by a quality, or filter the shelf. Selecting a second recording marks it on the same three scales as the first, so the two are compared by where they sit. The same library can also be seen as land, where choosing a recording closes the view in on it and names the recordings around it, on a shelf with search, or as the recordings that match one recording on one score: listed, set out by their other two scores on a chart you can zoom and move, and shown as a sheet in the block. The recording being matched stays put while you look at, play and compare its matches.
- **A playlist** : start with the recording you are on, or in a mood, and choose how the playlist moves: to another mood, or along a ready shape. The Explorer picks the recordings. See it in the block, as a row of its stones that turns as it plays, or walk it across the land. Pin the ones you like, swap one, try different ones for the rest, reorder, rename, undo, and save the playlist in your browser.
- **Explore and keep** : a playlist becomes a poster you can download.
- **How a recording becomes a stone** : a six-stage walk for any recording, from its sound to its scores, its place in the block and the stone cut for it.

A player stays with you from step to step. Its line is the recording's own loudness outline. A score describes a whole recording, and an opening is often its least typical part, so each recording starts at the first stretch that is typical of it, never far in, with the beginning one press away. A playlist moves past a recording that cannot play.

On a large display everything is drawn larger in proportion, so the composition is the same from a laptop to a 4K screen. The block is drawn with Three.js through React Three Fiber (`src/next/`). All 431 stones are drawn together, and only when something moves. If WebGL isn't available, flat drawings of the same stones take their place.

Playlists are chosen by the same rules as the first Explorer built on these recordings (`src/trajectoryDesign.ts` and `src/journeyDesign.ts`), which this one uses unchanged. That first Explorer still opens at [`?classic`](https://suyaji.github.io/being-good-demo/?classic), and both save playlists to the same place in your browser.

## The data

The 431 recordings come from [ccMixter](https://ccmixter.org) and the [Internet Archive](https://archive.org/details/netlabels), and are credited by title, artist, source, and license in [`public/data/recordings.csv`](public/data/recordings.csv) and in the app. Their RTP scores were computed ahead of time by the Being Good engine, and the Explorer works from those published values: filters, nearby music, and playlist generation all run in the browser. The engine itself is not part of this repository.

Recordings from the Internet Archive play from the Archive's own address. Recordings from ccMixter play from 96 kbps MP3 copies of the analyzed files, stored in `public/audio`. The waveform in the player is drawn from a loudness outline saved for each recording in `public/data/outlines`, so nothing is decoded in the browser.

The stones are cut ahead of time by `pnpm stones` (`scripts/cut-stones.mjs`) and published in `public/data/stones.json`. The script checks its own work: together the stones must fill the block.

Earlier versions are kept as tags. [`v2`](https://github.com/SUYAJI/being-good-demo/tree/v2) is the first Explorer on these 431 recordings, before it was rebuilt around the block. [`v1`](https://github.com/SUYAJI/being-good-demo/tree/v1) is the one before that, with 141 recordings scored by the original pipeline.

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
