# Being Good: Interactive Music Atlas

[Open the atlas](https://suyaji.github.io/being-good-demo/) and choose **Enter with sound**. It takes you through six steps, from one song to a playlist you can keep, in about three minutes.

Being Good describes music by how it sounds. Every song gets three scores from 1 to 5, for Rhythm, Texture and Pitch, which place it in a shared space. Songs that sit near each other share those qualities, so a playlist that moves through the space changes gradually from one song to the next.

In the atlas that space is a solid block, and every song is a stone cut from it: the part of the block that is nearer to that song than to any other. A song's mood is read from where its stone sits.

This is version 3, tagged [`v3`](https://github.com/SUYAJI/being-good-demo/tree/v3). It was designed and built by [Sky Fuzell-Casey](https://skyfuzellcasey.studio/), one of the inventors of Being Good.

## The six steps

1. **Entrance** : the 431 stones gather into the block, which you can turn.
2. **One song** : a single song. Its mood fills the screen, with its three scores on their scales, what the engine heard in it, and its credit. Drag across a small map of the block and the song, the colour and the mood change together.
3. **Three lessons** : Rhythm, Texture and Pitch, learned by ear. Five songs differ in one score while the other two stay nearly the same. Each stands on a scale numbered 1 to 5 with its own score under its name. Press one, then another, and compare. The lesson lists what the engine also heard in the song you pressed.
4. **The library** : every song, seen four ways around the one you have selected.
   - **Block** : open at the selected song, among its neighbours, by mood, sliced by a score, or whole.
   - **Land** : the songs laid out by Rhythm and Texture on ground that rises with Pitch. Choosing a song closes the view in on it and names the songs around it.
   - **Shelf** : every song by mood, with search and filters.
   - **Matches** : the songs that score about the same as one song on one score. They are listed, set out by their other two scores on a chart you can zoom and move, and shown as a sheet in the block. The song being matched stays put while you look at, play and compare its matches.
5. **A playlist** : start with the song you are on, or in a mood, and choose how the playlist moves. The atlas picks the songs. See it in the block, as a row of stones, or as a walk across the land. Pin songs, swap one, try different ones for the rest, reorder, rename, undo, and save it in your browser.
6. **Explore and keep** : the library again, with your playlist as a poster you can download.

Two things are there throughout. A panel beside the library shows the selected song: its mood and how deep in that mood it sits, the nearest other mood, its scores, and a second song marked on the same scales for comparison. A player stays at the foot of the screen from step to step, and its line is the song's own loudness from first second to last.

A score describes a whole song, and an opening is often its least typical part. So each song starts at the first stretch that is typical of it, never far in, with the beginning one press away. A playlist moves past a song that cannot play.

"How a song becomes a stone" is a six-stage walk, open from most screens, from a song's sound to its scores, its place in the block and the stone cut for it.

## How it is built

React 19, TypeScript, Vite, and Three.js through React Three Fiber. State is one Zustand store. Everything for this version is in `src/next/`.

| Where | What |
| --- | --- |
| `ExplorerNext.tsx` | The frame: the six steps, the transitions between them, the player and the credits. |
| `steps/` | One file for each step: `Entrance`, `OneSong`, `Lesson`, `Library`, `Playlist`. |
| `views/` | The four ways to see the library: `BlockView`, `LandView`, `ShelfView`, `LinksView` (Matches). |
| `scene/` | The 3D drawing: `Block` (all 431 stones drawn together), `Stone`, flat `Glyph` drawings, and `Marker`, which keeps page elements such as the orange dot on a place in a 3D scene. |
| `library.ts` | Everything worked out from the published data: neighbours, matches, moods, lesson songs, and the words used for a score. |
| `store.ts`, `player.ts`, `sound.ts`, `starts.ts` | What is selected and playing, the player's rules, audio, and where a song starts. |
| `playlist.ts` | A playlist as a thing that can be edited, named and saved. |
| `screen.ts`, `next.css` | Layout and scale. |

A few decisions that shape the rest:

- **Scenes are drawn only when something moves.** If WebGL is not available, flat drawings of the same stones take their place.
- **Scale is by kind.** On a display with more room than a laptop, display type, text, small text, controls and spacing each grow at their own rate up to their own limit, and none grows as fast as the window. A large screen is not a zoomed-in laptop, and the browser's own zoom still works. Margins are their own measures.
- **One meaning for each mark.** The orange dot is the selected song. A ring is the song it is compared with. A breathing ring is the song that is sounding.
- **Playlists are chosen by rules that predate this version** (`src/trajectoryDesign.ts` and `src/journeyDesign.ts`), used unchanged.
- **Nothing is computed about the audio in the browser.** Scores, moods, stones and loudness outlines are all published ahead of time.

## The data

The 431 songs come from [ccMixter](https://ccmixter.org) and the [Internet Archive](https://archive.org/details/netlabels), and are credited by title, artist, source and licence in [`public/data/recordings.csv`](public/data/recordings.csv) and in the app. Their scores were computed ahead of time by the Being Good engine, and the atlas works from those published values. The engine itself is not part of this repository.

Songs from the Internet Archive play from the Archive's own address. Songs from ccMixter play from 96 kbps MP3 copies of the analysed files, stored in `public/audio`. The line in the player is drawn from a loudness outline saved for each song in `public/data/outlines`.

The stones are cut ahead of time by `pnpm stones` (`scripts/cut-stones.mjs`) and published in `public/data/stones.json`. The script checks its own work: together the stones must fill the block.

## Versions

- [`v3`](https://github.com/SUYAJI/being-good-demo/tree/v3) : this one.
- [`v2`](https://github.com/SUYAJI/being-good-demo/tree/v2) : the first explorer on these 431 songs, before it was rebuilt around the block. It still opens inside the current site at [`?classic`](https://suyaji.github.io/being-good-demo/?classic), and both save playlists to the same place in your browser.
- [`v1`](https://github.com/SUYAJI/being-good-demo/tree/v1) : the one before that, with 141 songs scored by the original pipeline.

Branches named `archive/…` hold each published state of version 3 along the way.

## Running it

Needs Node 24 and pnpm.

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm verify
pnpm test
pnpm build
```

`pnpm verify` checks the published dataset: the number of songs, that every song has a source address or a stored copy to play from and a saved outline, that moods and positions agree, and that nothing in `public/` points to private files. The GitHub Pages workflow runs it along with the tests and the build before each deploy.
