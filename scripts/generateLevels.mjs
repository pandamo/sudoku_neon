import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createSeededRng,
  generatePuzzleForStar,
  countSolutions,
  evaluateDifficulty,
} from '../src/core/sudokuEngine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outFile = path.resolve(__dirname, '../src/core/levelsData.js');

const levels = {};

for (let star = 1; star <= 5; star++) {
  levels[star] = [];
  for (let level = 1; level <= 9; level++) {
    const seed = star * 10000 + level * 137 + 42;
    const rng = createSeededRng(seed);
    const generated = generatePuzzleForStar(star, rng);
    const sols = countSolutions(generated.givens, 2);
    const evalRes = evaluateDifficulty(generated.givens);
    if (sols !== 1) {
      throw new Error(`Star ${star} Level ${level} has ${sols} solutions!`);
    }
    levels[star].push({
      star,
      level,
      clueCount: evalRes.clueCount,
      techLevel: evalRes.maxLevel,
      givens: generated.givens,
      solution: generated.solution,
    });
    console.log(
      `Generated Star ${star} Level ${level}: clues=${evalRes.clueCount}, techLevel=${evalRes.maxLevel}`
    );
  }
}

const fileContent = `// Auto-generated & mathematically verified 45 Sudoku levels (5 stars x 9 levels)
// Every puzzle is verified to have a strict unique solution.

export const FIXED_LEVELS = ${JSON.stringify(levels, null, 2)};

export function getFixedLevel(star, level) {
  const starList = FIXED_LEVELS[star];
  if (!starList) return null;
  return starList.find((item) => item.level === level) || null;
}
`;

fs.writeFileSync(outFile, fileContent, 'utf-8');
console.log(`Successfully wrote 45 levels to ${outFile}`);
