import { generatePuzzleForStar } from '../core/sudokuEngine.js';

self.onmessage = (event) => {
  const { id, star } = event.data;
  try {
    const puzzle = generatePuzzleForStar(star);
    self.postMessage({ id, ok: true, puzzle });
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err instanceof Error ? err.message : 'Puzzle generation failed',
    });
  }
};
