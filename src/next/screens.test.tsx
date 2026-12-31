// @vitest-environment jsdom
import {
  act,
  cleanup,
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExplorerNext } from './ExplorerNext';
import { useExplorer } from './store';
import { servePublishedLibrary } from './testing';

// These tests run where there is no 3D, so every scene shows its flat drawing, and with movement
// turned down, so a step is on screen as soon as it is asked for. There is no sound here either,
// so playing and pausing are stood in for.
// A slow machine gets time to draw a screen before a test gives up on finding it.
configure({ asyncUtilTimeout: 6000 });
vi.setConfig({ testTimeout: 30000 });

beforeAll(() => {
  servePublishedLibrary();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockReturnValue();
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduce'),
    media: query,
  }));
});
beforeEach(() => {
  localStorage.clear();
  useExplorer.setState(useExplorer.getInitialState());
});
afterEach(cleanup);

async function enter() {
  render(<ExplorerNext />);
  fireEvent.click(await screen.findByRole('button', { name: 'Enter quietly' }));
  return screen.findByRole('heading', { name: 'Peaceful' });
}
const goToStep = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Step \\d: ${name}$`) }));
const logRows = () =>
  screen.getAllByRole('listitem').filter((row) => row.querySelector('.log-song'));
const logNames = () => logRows().map((row) => row.querySelector('b')?.textContent);

describe('the explorer', () => {
  it('opens by saying what it is, with the whole library counted', async () => {
    render(<ExplorerNext />);
    // It opens on the Being Good wordmark.
    expect(await screen.findByRole('heading', { name: 'being good' })).toBeTruthy();
    // How to use the block and how long the piece takes are said apart from what Being Good does.
    expect(
      screen.getByText('Drag the block to turn it. The six steps take about three minutes.'),
    ).toBeTruthy();
    expect(screen.getByText('songs, sorted by how they feel.')).toBeTruthy();
    expect(screen.getByText(/scores every song for its rhythm, texture and pitch/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Enter with sound' })).toBeTruthy();
  });

  it('shows one song with what the engine heard and the credit it is owed', async () => {
    await enter();
    expect(document.querySelector('.name-block .name')?.textContent).toBe('Whale Watcher');
    expect(screen.getByText('140 beats a minute')).toBeTruthy();
    // Each score is read off its own scale, in that scale's two words, and nothing is claimed beyond it.
    expect(screen.getByText('out of 5. Fairly still.')).toBeTruthy();
    expect(screen.getByText('out of 5. Fairly sparse.')).toBeTruthy();
    expect(screen.getByText('out of 5. Between low and high.')).toBeTruthy();
    expect(screen.getByText(/reads its mood from the three\s+together/)).toBeTruthy();
    // The stone's neighbours are counted, and how many of them are in another mood.
    expect(screen.getByText(/stone touches 19 others/)).toBeTruthy();
    expect(screen.getByText(/All of them are Peaceful too\./)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'ccMixter' }).getAttribute('href')).toContain(
      'ccmixter.org',
    );
    expect(
      screen.getByRole('link', { name: 'Attribution Noncommercial (3.0)' }).getAttribute('href'),
    ).toContain('creativecommons.org');
  });

  it("walks through how a song becomes a stone, with that song's own facts", async () => {
    await enter();
    fireEvent.click(screen.getByRole('button', { name: 'How a song becomes a stone' }));
    // The walk opens as a pop-up, which this environment never marks as open, so it is searched as hidden.
    const walk = within(document.querySelector('.making') as HTMLElement);
    expect(
      walk.getByRole('heading', { name: 'A song starts as sound', hidden: true }),
    ).toBeTruthy();
    fireEvent.click(walk.getByRole('button', { name: 'Next', hidden: true }));
    expect(walk.getByText('140 beats a minute')).toBeTruthy();
    fireEvent.click(walk.getByRole('button', { name: 'Next', hidden: true }));
    expect(walk.getByText(/estimates three scores\s+from 1 to 5/)).toBeTruthy();
    fireEvent.click(walk.getByRole('button', { name: 'Next', hidden: true }));
    fireEvent.click(walk.getByRole('button', { name: 'Next', hidden: true }));
    expect(walk.getByText(/This one touches 19 others/)).toBeTruthy();
    // A stone's shape is the explorer's doing, and the walk says so.
    expect(walk.getByText(/It is not a property of the song.s sound/)).toBeTruthy();
    fireEvent.click(walk.getByRole('button', { name: 'Next', hidden: true }));
    fireEvent.click(walk.getByRole('button', { name: 'Back to the explorer', hidden: true }));
    expect(document.querySelector('.making')).toBeNull();
  });

  it('teaches a score by ear, and its readout follows the song that is sounding', async () => {
    await enter();
    fireEvent.click(screen.getByRole('button', { name: 'Next: three lessons' }));
    // A lesson is headed by its score, and the scale under the stones is numbered 1 to 5.
    expect(await screen.findByRole('heading', { name: 'Rhythm' })).toBeTruthy();
    expect([...document.querySelectorAll('.edge b')].map((tick) => tick.textContent)).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
    ]);
    expect(screen.getByText(/It is not the same as tempo/)).toBeTruthy();
    // With sound off the lesson does not promise that a press will be heard. It offers to turn sound on.
    expect(screen.getByRole('button', { name: 'Turn it on' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Orc March, Rhythm 1.6' }));
    // With one stone pressed and sound off, the way to hear it is offered beside it.
    expect(screen.getByRole('button', { name: 'Turn sound on and play it' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Floating, Rhythm 3.7' }));
    expect(document.querySelector('.readout .num')?.textContent).toBe('3.7');
    expect(screen.getByText('Fairly driving.')).toBeTruthy();
    // What the engine published about this song is shown beside the score, not an invented description.
    const heard = within(screen.getByLabelText('What the engine also heard in this song'));
    expect(heard.getByText('Pace').nextElementSibling?.textContent).toBe('97 beats a minute');
    // Sound was never turned on, and the readout says so in place of claiming to play.
    expect(screen.getByText('Sound is off')).toBeTruthy();
    // Hearing the first stone again moves the readout to it: it names the song that is sounding.
    const again = within(screen.getByRole('group', { name: 'Hear either of the two again' }));
    fireEvent.click(again.getByRole('button', { name: 'Orc March' }));
    expect(document.querySelector('.readout .num')?.textContent).toBe('1.6');
    expect(document.querySelector('.playing .name')?.textContent).toBe('Orc March');
    expect(screen.getByText('Playing')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Pitch' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next: the library' }));
    expect(await screen.findByRole('heading', { name: 'The block' })).toBeTruthy();
  });

  it('shows the whole library four ways around the selected song', async () => {
    await enter();
    goToStep('The library');
    const panel = within(await screen.findByRole('complementary', { name: 'The selected song' }));
    expect(panel.getByRole('heading', { name: 'Whale Watcher' })).toBeTruthy();
    expect(panel.getByText('Its 19 neighbours in the block')).toBeTruthy();
    expect(
      panel.getByText(
        '34 songs score about the same for Rhythm. Six of them are also neighbours in the block.',
      ),
    ).toBeTruthy();
    expect(panel.getByText(/Well inside Peaceful/)).toBeTruthy();
    // Until a second song is chosen, the line above the scales says what will appear there.
    expect(panel.getByText(/Point at another song, or choose one/)).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Shelf' }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'orc march' } });
    expect(screen.getByText('1 song matches.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Orc March' }));
    expect(panel.getByRole('heading', { name: 'Orc March' })).toBeTruthy();
    // The song selected before is marked on the same three scales, with its scores beside this one's.
    expect(panel.getByRole('button', { name: 'Whale Watcher' })).toBeTruthy();
    expect(panel.getByText(/out of 5\. Still\. Whale Watcher: 2\.5\./)).toBeTruthy();
    fireEvent.click(panel.getByRole('button', { name: 'Stop comparing' }));
    expect(panel.getByText(/Point at another song, or choose one/)).toBeTruthy();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzzz' } });
    expect(screen.getByText('No song matches that.')).toBeTruthy();

    // A score's matches open as a chart, drawn on the other two scores, with every match listed.
    fireEvent.click(panel.getByRole('button', { name: /songs match its Texture\. Show them\./ }));
    expect(screen.getByRole('tab', { name: 'Matches' }).getAttribute('aria-selected')).toBe('true');
    const score = within(screen.getByRole('group', { name: 'Which score the songs match on' }));
    expect(score.getByRole('button', { name: 'Texture' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    const matched = () => document.querySelector('.reference-name')?.textContent;
    expect(matched()).toMatch(/^Orc March by /);
    expect(screen.getByText(/songs score about the same as it for Texture/)).toBeTruthy();
    // What counts as about the same is said once, with the matches.
    expect(screen.getByText(/About the same means within 0\.15 of a point/)).toBeTruthy();
    expect(screen.getByText('Rhythm: still to driving')).toBeTruthy();
    expect(screen.getByText('Pitch: low to high')).toBeTruthy();
    const list = within(screen.getByRole('list', { name: 'Songs matching Orc March in Texture' }));
    const rows = list.getAllByRole('listitem');
    expect(rows[0].textContent).toMatch(/^Orc March by .+The song being matched$/);
    expect(rows.length).toBe(
      Number(screen.getByText(/songs score about the same as it/).textContent?.match(/^\d+/)?.[0]) +
        1,
    );

    // Looking at a match selects it and compares it with the song being matched, which stays put.
    fireEvent.click(within(rows[1]).getAllByRole('button')[0]);
    const found = document.querySelector('.panel .name')?.textContent as string;
    expect(found).not.toBe('Orc March');
    expect(matched()).toMatch(/^Orc March by /);
    expect(document.querySelector('.comparing-with')?.textContent).toMatch(
      /^Compared with Orc March, /,
    );
    expect(panel.queryByRole('button', { name: 'Stop comparing' })).toBeNull();
    // It is still the song being matched after a look at the same songs in another view.
    fireEvent.click(screen.getByRole('tab', { name: 'Shelf' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Matches' }));
    expect(matched()).toMatch(/^Orc March by /);
    // The same songs are shown in the block.
    fireEvent.click(screen.getByRole('button', { name: 'In the block' }));
    expect(
      screen.getByText(/In the block they make one sheet across Rhythm and Pitch/),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Chart' }));
    // Only when asked does the selected song become the one being matched.
    fireEvent.click(screen.getByRole('button', { name: 'Match this song instead' }));
    expect(matched()?.startsWith(`${found} by `)).toBe(true);
    // Simple and Full are offered only where there is more to show.
    expect(screen.queryByRole('button', { name: 'Full' })).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Land' }));
    expect(screen.getByText(/This view needs 3D/)).toBeTruthy();
  });

  it('slices the block by a quality, and filters the shelf by mood and score', async () => {
    await enter();
    goToStep('The library');
    // The block starts simple. Slicing, pulling apart and the shelf's filters come out with Full.
    expect(screen.queryByRole('button', { name: 'Sliced' })).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Full' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sliced' }));
    const kept = () =>
      Number(
        screen
          .getByText(/^Every song with \w+ up to \d\.\d: \d+ of 431\.$/)
          .textContent?.match(/: (\d+) of/)?.[1],
      );
    const atThree = kept();
    expect(atThree).toBeGreaterThan(0);
    expect(atThree).toBeLessThan(431);
    fireEvent.change(screen.getByRole('slider', { name: 'Pitch up to' }), {
      target: { value: '2' },
    });
    expect(kept()).toBeLessThan(atThree);
    fireEvent.click(screen.getByRole('button', { name: 'Rhythm' }));
    expect(screen.getByRole('slider', { name: 'Rhythm up to' })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Shelf' }));
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    const filters = within(screen.getByRole('group', { name: 'Filters' }));
    // Every mood starts switched on. Switching Sad off leaves the other 412 songs.
    fireEvent.click(filters.getByRole('button', { name: 'Sad' }));
    expect(await screen.findByText('412 songs match.')).toBeTruthy();
    fireEvent.change(filters.getByRole('combobox', { name: 'Rhythm from' }), {
      target: { value: '4' },
    });
    await waitFor(() =>
      expect(
        Number(screen.getByText(/songs? match(es)?\.$/).textContent?.match(/^\d+/)?.[0]),
      ).toBeLessThan(412),
    );
    fireEvent.click(filters.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect(screen.queryByText(/match(es)?\.$/)).toBeNull());
  });

  it('makes a playlist, lets it be changed and undone, saves it, and arrives at its poster', async () => {
    await enter();
    goToStep('A playlist');
    const ends = within(await screen.findByRole('group', { name: 'Where it ends' }));
    fireEvent.click(ends.getByRole('button', { name: /^Manic/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Make the playlist' }));
    expect(await screen.findByRole('heading', { name: 'Peaceful to Manic' })).toBeTruthy();
    expect(screen.getByText(/It passes through four moods\./)).toBeTruthy();
    expect(logRows()).toHaveLength(7);
    expect(screen.getByText(/Peaceful → Manic · 7 songs/)).toBeTruthy();

    const made = logNames();
    fireEvent.click(within(logRows()[0]).getByRole('button', { name: /^Pin / }));
    expect(within(logRows()[0]).getByText('Pinned')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Replace the others' }));
    expect(logNames()[0]).toBe(made[0]);
    expect(logNames().slice(1)).not.toEqual(made.slice(1));
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(logNames()).toEqual(made);
    fireEvent.click(within(logRows()[1]).getByRole('button', { name: /^Move .* later$/ }));
    expect(logNames()[2]).toBe(made[1]);

    fireEvent.click(screen.getByRole('button', { name: 'Save playlist' }));
    await waitFor(() => expect(screen.getByText('Saved in this browser.')).toBeTruthy());
    expect(JSON.parse(localStorage.getItem('being-good-demo.playlists.v1') ?? '[]')[0].name).toBe(
      'Peaceful to Manic',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Make a poster' }));
    expect(
      await screen.findByRole('img', { name: 'Poster of the playlist Peaceful to Manic' }),
    ).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Poster' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('button', { name: 'Download poster' })).toBeTruthy();
  });

  it('keeps a playlist playing while a stone is only looked at, and sets it aside when one is played', async () => {
    await enter();
    goToStep('A playlist');
    const ends = within(await screen.findByRole('group', { name: 'Where it ends' }));
    fireEvent.click(ends.getByRole('button', { name: /^Manic/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Make the playlist' }));
    await screen.findByRole('heading', { name: 'Peaceful to Manic' });
    act(() => useExplorer.setState({ sound: true }));
    const player = within(screen.getByRole('region', { name: 'Player' }));
    expect(player.getByText(/^Playlist · 1 of 7/)).toBeTruthy();

    goToStep('The library');
    fireEvent.click(await screen.findByRole('tab', { name: 'Shelf' }));
    fireEvent.click(screen.getByRole('button', { name: 'Orc March' }));
    expect(player.getByText(/^Playlist · 1 of 7/)).toBeTruthy();

    const panel = within(screen.getByRole('complementary', { name: 'The selected song' }));
    // What is sounding and what is selected differ here, and the panel says which is which.
    expect(document.querySelector('.now-playing')?.textContent).toMatch(
      /Playing: Whale Watcher by .+\. Select it/,
    );
    fireEvent.click(panel.getByRole('button', { name: 'Play this song' }));
    expect(player.getByText(/^One song · playlist paused/)).toBeTruthy();
    fireEvent.click(player.getByRole('button', { name: 'Back to the playlist' }));
    expect(player.getByText(/^Playlist · 1 of 7/)).toBeTruthy();
  });

  it("carries the visitor's choices from one step to the next", async () => {
    await enter();
    // From one song straight to that song among the stones that touch it.
    fireEvent.click(screen.getByRole('button', { name: 'See its neighbours' }));
    expect(
      (await screen.findByRole('button', { name: 'Its neighbours' })).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(screen.getByText(/^Whale Watcher touches 19 stones\./)).toBeTruthy();

    // The stone pressed last in a lesson is the song the block opens on.
    goToStep('Three lessons');
    fireEvent.click(await screen.findByRole('button', { name: 'Orc March, Rhythm 1.6' }));
    fireEvent.click(screen.getByRole('button', { name: 'Floating, Rhythm 3.7' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Pitch' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next: the library' }));
    const panel = within(await screen.findByRole('complementary', { name: 'The selected song' }));
    expect(panel.getByRole('heading', { name: 'Floating' })).toBeTruthy();
    expect(panel.getByText(/^With a little more Rhythm it would be Manic\.$/)).toBeTruthy();

    // A mood is a place to go: its button shows that mood's stones and says how many there are.
    fireEvent.click(screen.getByRole('button', { name: 'Manic' }));
    expect(
      screen.getByText('60 songs are Manic. This is where they sit in the block.'),
    ).toBeTruthy();

    // A playlist begins with the song in focus unless a mood is asked for.
    goToStep('A playlist');
    expect(
      (await screen.findByRole('button', { name: /^With Floating by / })).getAttribute(
        'aria-pressed',
      ),
    ).toBe('true');
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Where it ends' })).getByRole('button', {
        name: /^Manic/,
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Make the playlist' }));
    await screen.findByRole('tab', { name: 'On the land' });
    expect(logNames()[0]).toBe('Floating');
    expect(document.querySelector('.at-now')?.textContent).toMatch(
      /Up next, .+\. (Listen for .+\.|Its three scores are almost the same as this song.s\.)$/,
    );
  });

  it('says so when a song cannot play', async () => {
    await enter();
    act(() => useExplorer.getState().songFailed());
    expect(screen.getByText('That song could not play. Try another.')).toBeTruthy();
    // A browser that holds the sound back is not a broken song, and is not blamed on one.
    act(() => useExplorer.getState().songFailed(true));
    expect(screen.getByText('Your browser held the sound back. Press play again.')).toBeTruthy();
  });

  it('keeps a playlist going past a song that cannot play', async () => {
    await enter();
    goToStep('A playlist');
    const ends = within(await screen.findByRole('group', { name: 'Where it ends' }));
    fireEvent.click(ends.getByRole('button', { name: /^Manic/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Make the playlist' }));
    await screen.findByRole('tab', { name: 'On the land' });
    const { draft } = useExplorer.getState();
    act(() => useExplorer.getState().playDraft(0));
    act(() => useExplorer.getState().songFailed());
    expect(useExplorer.getState().listening.song).toBe(draft?.songs[1]);
    expect(useExplorer.getState().listening.playing).toBe(true);
    expect(screen.getByText('A song could not play, so the playlist moved on.')).toBeTruthy();
    // The last song has nothing after it, so there the playlist rests and says why.
    act(() => useExplorer.getState().playDraft(6));
    act(() => useExplorer.getState().songFailed());
    expect(useExplorer.getState().listening.playing).toBe(false);
    expect(screen.getByText('That song could not play. Try another.')).toBeTruthy();
  });

  it('says who made it, and credits every song once the credits are opened', async () => {
    await enter();
    const about = document.querySelector('.about') as HTMLElement;
    expect(about.querySelectorAll('.credits li')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'About and credits' }));
    // The maker is named, and the name leads to the rest of their work, here and in the foot.
    expect(within(about).getByText(/designed and built by/)).toBeTruthy();
    const makers = screen.getAllByRole('link', { name: 'Sky Fuzell-Casey', hidden: true });
    expect(makers).toHaveLength(2);
    makers.forEach((maker) =>
      expect(maker.getAttribute('href')).toBe('https://skyfuzellcasey.studio/'),
    );
    expect(about.querySelectorAll('.credits li')).toHaveLength(431);
  });
});
