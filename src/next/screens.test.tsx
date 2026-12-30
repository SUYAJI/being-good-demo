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
    expect(await screen.findByRole('heading', { name: 'explorer' })).toBeTruthy();
    expect(screen.getByText('songs, organized by how they sound.')).toBeTruthy();
    expect(screen.getByText(/place set by its rhythm, texture and pitch/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Enter with sound' })).toBeTruthy();
  });

  it('shows one song with what the engine heard and the credit it is owed', async () => {
    await enter();
    expect(document.querySelector('.name-block .name')?.textContent).toBe('Surprise Me');
    expect(screen.getByText('107 beats a minute')).toBeTruthy();
    expect(screen.getByText('sad and tender')).toBeTruthy();
    expect(screen.getAllByText('out of 5.')).toHaveLength(3);
    expect(screen.getByRole('link', { name: 'ccMixter' }).getAttribute('href')).toContain(
      'ccmixter.org',
    );
    expect(
      screen.getByRole('link', { name: 'Attribution Noncommercial (3.0)' }).getAttribute('href'),
    ).toContain('creativecommons.org');
  });

  it("walks through how a recording becomes a stone, with that song's own facts", async () => {
    await enter();
    fireEvent.click(screen.getByRole('button', { name: 'How this stone was made' }));
    // The walk opens as a pop-up, which this environment never marks as open, so it is searched as hidden.
    const walk = within(document.querySelector('.making') as HTMLElement);
    expect(walk.getByRole('heading', { name: 'It starts as sound.', hidden: true })).toBeTruthy();
    fireEvent.click(walk.getByRole('button', { name: 'Next', hidden: true }));
    expect(walk.getByText('107 beats a minute')).toBeTruthy();
    fireEvent.click(walk.getByRole('button', { name: 'Next', hidden: true }));
    expect(walk.getByText(/estimates three scores\s+from 1 to 5/)).toBeTruthy();
    fireEvent.click(walk.getByRole('button', { name: 'Next', hidden: true }));
    fireEvent.click(walk.getByRole('button', { name: 'Next', hidden: true }));
    expect(walk.getByText(/This one touches 17\s+other stones/)).toBeTruthy();
    fireEvent.click(walk.getByRole('button', { name: 'Next', hidden: true }));
    fireEvent.click(walk.getByRole('button', { name: 'Back to the explorer', hidden: true }));
    expect(document.querySelector('.making')).toBeNull();
  });

  it('teaches a quality against a reference stone, each stone named for a screen reader', async () => {
    await enter();
    fireEvent.click(screen.getByRole('button', { name: 'Next: three lessons' }));
    expect(await screen.findByRole('heading', { name: 'How it moves.' })).toBeTruthy();
    expect(screen.getByText(/It is not simply tempo/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Orc March, Rhythm 1.6' }));
    expect(
      screen.getByRole('button', { name: 'Orc March, Rhythm 1.6, the reference' }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Floating, Rhythm 3.7' }));
    expect(screen.getByRole('button', { name: 'Reference: Orc March' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Comparing: Floating' })).toBeTruthy();
    expect(document.querySelector('.readout .num')?.textContent).toBe('3.7');
    // A third stone is still heard against the first.
    fireEvent.click(screen.getByRole('button', { name: 'sumerki, Rhythm 2.4' }));
    expect(screen.getByRole('button', { name: 'Reference: Orc March' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Comparing: sumerki' })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Pitch' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next: the whole block' }));
    expect(await screen.findByText('431 stones.')).toBeTruthy();
  });

  it('shows the whole library four ways around the song in focus', async () => {
    await enter();
    goToStep('The whole block');
    const panel = within(await screen.findByRole('complementary', { name: 'The song in focus' }));
    expect(panel.getByRole('heading', { name: 'Surprise Me' })).toBeTruthy();
    expect(panel.getByText('Touches 17 stones')).toBeTruthy();
    expect(panel.getByText(/Well inside Peaceful/)).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Shelf' }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'orc march' } });
    expect(screen.getByText('1 song matches.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Orc March' }));
    expect(panel.getByRole('heading', { name: 'Orc March' })).toBeTruthy();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzzz' } });
    expect(screen.getByText('No song matches that.')).toBeTruthy();

    fireEvent.click(panel.getByRole('button', { name: /^Texture · \d+ sounds? as full/ }));
    expect(screen.getByRole('tab', { name: 'Links' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText(/they differ in how they move and where they sit/)).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Land' }));
    expect(screen.getByText(/This view needs 3D/)).toBeTruthy();
  });

  it('slices the block by a quality, and filters the shelf by mood and score', async () => {
    await enter();
    goToStep('The whole block');
    fireEvent.click(await screen.findByRole('button', { name: 'Sliced' }));
    const kept = () =>
      Number(
        screen.getByText(/^Up to \d\.\d · \d+ of 431 songs$/).textContent?.match(/· (\d+) of/)?.[1],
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
    const ends = within(await screen.findByRole('group', { name: 'It ends' }));
    fireEvent.click(ends.getByRole('button', { name: /^Manic/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Make the playlist' }));
    expect(await screen.findByRole('heading', { name: 'Calm to wild' })).toBeTruthy();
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
      'Calm to wild',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Make a poster' }));
    expect(
      await screen.findByRole('img', { name: 'Poster of the playlist Calm to wild' }),
    ).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Poster' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('button', { name: 'Download poster' })).toBeTruthy();
  });

  it('keeps a playlist playing while a stone is only looked at, and sets it aside when one is played', async () => {
    await enter();
    goToStep('A playlist');
    const ends = within(await screen.findByRole('group', { name: 'It ends' }));
    fireEvent.click(ends.getByRole('button', { name: /^Manic/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Make the playlist' }));
    await screen.findByRole('heading', { name: 'Calm to wild' });
    act(() => useExplorer.setState({ sound: true }));
    const player = within(screen.getByRole('region', { name: 'Player' }));
    expect(player.getByText(/^Playlist · 1 of 7/)).toBeTruthy();

    goToStep('The whole block');
    fireEvent.click(await screen.findByRole('tab', { name: 'Shelf' }));
    fireEvent.click(screen.getByRole('button', { name: 'Orc March' }));
    expect(player.getByText(/^Playlist · 1 of 7/)).toBeTruthy();

    const panel = within(screen.getByRole('complementary', { name: 'The song in focus' }));
    fireEvent.click(panel.getByRole('button', { name: 'Play this song' }));
    expect(player.getByText(/^Trying a song/)).toBeTruthy();
    fireEvent.click(player.getByRole('button', { name: 'Back to the playlist' }));
    expect(player.getByText(/^Playlist · 1 of 7/)).toBeTruthy();
  });

  it('says so when a song cannot play', async () => {
    await enter();
    act(() => useExplorer.getState().songFailed());
    expect(screen.getByRole('status').textContent).toBe('That song could not play. Try another.');
  });

  it('says who made it, and credits every song once the credits are opened', async () => {
    await enter();
    const about = document.querySelector('.about') as HTMLElement;
    expect(about.querySelectorAll('.credits li')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'About and credits' }));
    expect(within(about).getByText(/designed and built by Sky Fuzell-Casey/)).toBeTruthy();
    expect(about.querySelectorAll('.credits li')).toHaveLength(431);
  });
});
