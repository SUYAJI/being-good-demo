// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExplorerNext } from './ExplorerNext';
import { useExplorer } from './store';
import { servePublishedLibrary } from './testing';

// These tests run where there is no 3D, so every scene shows its flat drawing, and with movement
// turned down, so a step is on screen as soon as it is asked for.
beforeAll(() => {
  servePublishedLibrary();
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

describe('the new explorer', () => {
  it('opens on the entrance with the whole library counted', async () => {
    render(<ExplorerNext />);
    expect(await screen.findByRole('heading', { name: 'explorer' })).toBeTruthy();
    expect(screen.getByText(/of 431 songs found/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Enter with sound' })).toBeTruthy();
  });

  it('shows one song with what the engine heard and the credit it is owed', async () => {
    await enter();
    expect(document.querySelector('.name-block .name')?.textContent).toBe('Surprise Me');
    expect(screen.getByText('107 beats a minute')).toBeTruthy();
    expect(screen.getByText('sad and tender')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'ccMixter' }).getAttribute('href')).toContain(
      'ccmixter.org',
    );
    expect(
      screen.getByRole('link', { name: 'Attribution Noncommercial (3.0)' }).getAttribute('href'),
    ).toContain('creativecommons.org');
  });

  it('teaches a quality by pressing two stones, then leads on to the whole block', async () => {
    await enter();
    fireEvent.click(screen.getByRole('button', { name: 'Next: three lessons' }));
    expect(await screen.findByRole('heading', { name: 'How it moves.' })).toBeTruthy();
    expect(screen.getByText(/It is not simply tempo/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Orc March' }));
    fireEvent.click(screen.getByRole('button', { name: 'Floating' }));
    expect(screen.getByText(/after Orc March/)).toBeTruthy();
    expect(document.querySelector('.readout .num')?.textContent).toMatch(/^\d\.\d$/);
    fireEvent.click(screen.getByRole('tab', { name: 'Pitch' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next: the whole block' }));
    expect(await screen.findByText('431 stones.')).toBeTruthy();
  });

  it('shows the whole library four ways around the song in focus', async () => {
    await enter();
    goToStep('The whole block');
    const panel = within(await screen.findByRole('complementary', { name: 'The song in focus' }));
    expect(panel.getByRole('heading', { name: 'Surprise Me' })).toBeTruthy();
    expect(panel.getByText(/touches 17 stones/)).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Shelf' }));
    expect(
      screen
        .getAllByRole('button', { pressed: true })
        .some((item) => item.textContent === 'Surprise Me'),
    ).toBe(true);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'orc march' } });
    expect(screen.getByText('1 songs shown')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Orc March' }));
    expect(panel.getByRole('heading', { name: 'Orc March' })).toBeTruthy();

    fireEvent.click(panel.getByRole('button', { name: /^Sounds as full/ }));
    expect(screen.getByRole('tab', { name: 'Links' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText(/they differ in how they move and where they sit/)).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Land' }));
    expect(screen.getByText(/This view needs 3D/)).toBeTruthy();
  });

  it('makes a playlist between two moods, steps through it, keeps it, and turns it into a poster', async () => {
    await enter();
    goToStep('A playlist');
    const ends = within(await screen.findByRole('group', { name: 'It ends' }));
    fireEvent.click(ends.getByRole('button', { name: /^Manic/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Make the playlist' }));
    expect(await screen.findByRole('heading', { name: 'Calm to wild' })).toBeTruthy();
    expect(
      screen.getAllByRole('listitem').filter((row) => row.querySelector('.log-song')),
    ).toHaveLength(7);
    expect(screen.getByText(/^At 1 of 7/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText(/^At 2 of 7/)).toBeTruthy();
    expect(screen.getByText(/^It moves (more|less|about the same), /)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Keep this playlist' }));
    await waitFor(() =>
      expect(screen.getByText('"Calm to wild" is kept in this browser.')).toBeTruthy(),
    );
    expect(JSON.parse(localStorage.getItem('being-good-demo.playlists.v1') ?? '[]')[0].name).toBe(
      'Calm to wild',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Make a poster' }));
    expect(
      await screen.findByRole('img', { name: 'Poster of the playlist Calm to wild' }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Keep the poster' })).toBeTruthy();
  });

  it('says so when a song cannot play', async () => {
    await enter();
    act(() => useExplorer.getState().songFailed());
    expect(screen.getByRole('status').textContent).toBe('That song could not play. Try another.');
  });
});
