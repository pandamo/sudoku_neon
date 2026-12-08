/**
 * Pure Sudoku engine: bitmask solver, uniqueness checker,
 * human-logic difficulty grader, and 1-6 star puzzle generator.
 */

const ALL_MASK = 0b1111111110; // bits 1..9
const BIT_TO_DIGIT = new Int8Array(1025);
for (let d = 1; d <= 9; d++) {
  BIT_TO_DIGIT[1 << d] = d;
}

const UNITS = (() => {
  const list = [];
  for (let r = 0; r < 9; r++) {
    list.push(Array.from({ length: 9 }, (_, c) => [r, c]));
  }
  for (let c = 0; c < 9; c++) {
    list.push(Array.from({ length: 9 }, (_, r) => [r, c]));
  }
  for (let br = 0; br < 3; br++) {
    for (let bc = 0; bc < 3; bc++) {
      const cells = [];
      for (let dr = 0; dr < 3; dr++) {
        for (let dc = 0; dc < 3; dc++) {
          cells.push([br * 3 + dr, bc * 3 + dc]);
        }
      }
      list.push(cells);
    }
  }
  return list;
})();

function bitIndex(singleBitMask) {
  return 31 - Math.clz32(singleBitMask);
}

export function createSeededRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function cloneBoard(board) {
  return board.map((row) => row.slice());
}

export function shuffleArray(arr, rng = Math.random) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function boxIndex(r, c) {
  return Math.floor(r / 3) * 3 + Math.floor(c / 3);
}

function popcount(mask) {
  let count = 0;
  let m = mask;
  while (m) {
    m &= m - 1;
    count++;
  }
  return count;
}

function maskToDigits(mask) {
  const digits = [];
  for (let d = 1; d <= 9; d++) {
    if (mask & (1 << d)) digits.push(d);
  }
  return digits;
}

/**
 * Counts solutions up to `limit` using in-place MRV swap and bitmask LSB extraction.
 */
export function countSolutions(board, limit = 2) {
  const rows = new Int32Array(9);
  const cols = new Int32Array(9);
  const boxes = new Int32Array(9);
  const emptyR = new Uint8Array(81);
  const emptyC = new Uint8Array(81);
  let emptyLen = 0;

  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const v = board[r][c];
      if (v !== 0) {
        const bit = 1 << v;
        const b = boxIndex(r, c);
        if ((rows[r] & bit) || (cols[c] & bit) || (boxes[b] & bit)) {
          return 0;
        }
        rows[r] |= bit;
        cols[c] |= bit;
        boxes[b] |= bit;
      } else {
        emptyR[emptyLen] = r;
        emptyC[emptyLen] = c;
        emptyLen++;
      }
    }
  }

  let solutions = 0;

  function dfs(filledCount) {
    if (solutions >= limit) return;
    if (filledCount === emptyLen) {
      solutions++;
      return;
    }

    // Find empty cell with Minimum Remaining Values (MRV) over [filledCount..emptyLen)
    let bestIdx = filledCount;
    let bestMask = 0;
    let bestCount = 10;

    for (let i = filledCount; i < emptyLen; i++) {
      const r = emptyR[i];
      const c = emptyC[i];
      const b = boxIndex(r, c);
      const mask = ALL_MASK & ~(rows[r] | cols[c] | boxes[b]);
      const cnt = popcount(mask);
      if (cnt === 0) return;
      if (cnt < bestCount) {
        bestCount = cnt;
        bestMask = mask;
        bestIdx = i;
        if (cnt === 1) break;
      }
    }

    // Swap chosen cell to filledCount in-place
    if (bestIdx !== filledCount) {
      const tr = emptyR[filledCount];
      const tc = emptyC[filledCount];
      emptyR[filledCount] = emptyR[bestIdx];
      emptyC[filledCount] = emptyC[bestIdx];
      emptyR[bestIdx] = tr;
      emptyC[bestIdx] = tc;
    }

    const r = emptyR[filledCount];
    const c = emptyC[filledCount];
    const b = boxIndex(r, c);

    let m = bestMask;
    while (m) {
      const bit = m & -m;
      m ^= bit;
      rows[r] |= bit;
      cols[c] |= bit;
      boxes[b] |= bit;

      dfs(filledCount + 1);

      rows[r] &= ~bit;
      cols[c] &= ~bit;
      boxes[b] &= ~bit;

      if (solutions >= limit) return;
    }
  }

  dfs(0);
  return solutions;
}

/**
 * Solves a board and returns the solution matrix or null if unsolvable.
 */
export function solveBoard(board, rng = null) {
  const rows = new Int32Array(9);
  const cols = new Int32Array(9);
  const boxes = new Int32Array(9);
  const grid = board.map((r) => r.slice());
  const emptyR = new Uint8Array(81);
  const emptyC = new Uint8Array(81);
  let emptyLen = 0;

  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const v = grid[r][c];
      if (v !== 0) {
        const bit = 1 << v;
        const b = boxIndex(r, c);
        if ((rows[r] & bit) || (cols[c] & bit) || (boxes[b] & bit)) {
          return null;
        }
        rows[r] |= bit;
        cols[c] |= bit;
        boxes[b] |= bit;
      } else {
        emptyR[emptyLen] = r;
        emptyC[emptyLen] = c;
        emptyLen++;
      }
    }
  }

  function dfs(filledCount) {
    if (filledCount === emptyLen) return true;

    let bestIdx = filledCount;
    let bestMask = 0;
    let bestCount = 10;

    for (let i = filledCount; i < emptyLen; i++) {
      const r = emptyR[i];
      const c = emptyC[i];
      const b = boxIndex(r, c);
      const mask = ALL_MASK & ~(rows[r] | cols[c] | boxes[b]);
      const cnt = popcount(mask);
      if (cnt === 0) return false;
      if (cnt < bestCount) {
        bestCount = cnt;
        bestMask = mask;
        bestIdx = i;
        if (cnt === 1) break;
      }
    }

    if (bestIdx !== filledCount) {
      const tr = emptyR[filledCount];
      const tc = emptyC[filledCount];
      emptyR[filledCount] = emptyR[bestIdx];
      emptyC[filledCount] = emptyC[bestIdx];
      emptyR[bestIdx] = tr;
      emptyC[bestIdx] = tc;
    }

    const r = emptyR[filledCount];
    const c = emptyC[filledCount];
    const b = boxIndex(r, c);

    if (rng) {
      const digits = shuffleArray(maskToDigits(bestMask), rng);
      for (const d of digits) {
        const bit = 1 << d;
        grid[r][c] = d;
        rows[r] |= bit;
        cols[c] |= bit;
        boxes[b] |= bit;

        if (dfs(filledCount + 1)) return true;

        grid[r][c] = 0;
        rows[r] &= ~bit;
        cols[c] &= ~bit;
        boxes[b] &= ~bit;
      }
      return false;
    }

    let m = bestMask;
    while (m) {
      const bit = m & -m;
      m ^= bit;
      grid[r][c] = BIT_TO_DIGIT[bit];
      rows[r] |= bit;
      cols[c] |= bit;
      boxes[b] |= bit;

      if (dfs(filledCount + 1)) return true;

      grid[r][c] = 0;
      rows[r] &= ~bit;
      cols[c] &= ~bit;
      boxes[b] &= ~bit;
    }
    return false;
  }

  return dfs(0) ? grid : null;
}

/**
 * Generates a random complete 9x9 valid Sudoku board.
 */
export function generateFullBoard(rng = Math.random) {
  const empty = Array.from({ length: 9 }, () => Array(9).fill(0));
  // Fill diagonal 3x3 boxes independently first for uniform randomness & speed
  for (let box = 0; box < 3; box++) {
    const nums = shuffleArray([1, 2, 3, 4, 5, 6, 7, 8, 9], rng);
    let idx = 0;
    for (let dr = 0; dr < 3; dr++) {
      for (let dc = 0; dc < 3; dc++) {
        empty[box * 3 + dr][box * 3 + dc] = nums[idx++];
      }
    }
  }
  return solveBoard(empty, rng);
}

/**
 * Human-logic difficulty grader.
 * Evaluates maximum technique level required (1..6):
 *   1: Naked Single only
 *   2: Hidden Single
 *   3: Pointing/Claiming & Naked Pairs
 *   4: Hidden Pairs / Naked Triples / X-Wing
 *   5: Hidden Triples / XY-Wing / Swordfish
 *   6: Requires forcing chains / backtracking
 */
export function evaluateDifficulty(board) {
  const grid = board.map((r) => r.slice());
  const cands = Array.from({ length: 9 }, () => new Int32Array(9));

  let clueCount = 0;
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (grid[r][c] !== 0) clueCount++;
    }
  }

  function recomputeCands() {
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (grid[r][c] !== 0) {
          cands[r][c] = 0;
          continue;
        }
        let used = 0;
        for (let i = 0; i < 9; i++) {
          if (grid[r][i]) used |= 1 << grid[r][i];
          if (grid[i][c]) used |= 1 << grid[i][c];
        }
        const br = Math.floor(r / 3) * 3;
        const bc = Math.floor(c / 3) * 3;
        for (let dr = 0; dr < 3; dr++) {
          for (let dc = 0; dc < 3; dc++) {
            const v = grid[br + dr][bc + dc];
            if (v) used |= 1 << v;
          }
        }
        cands[r][c] = ALL_MASK & ~used;
      }
    }
  }

  function placeDigit(r, c, d) {
    grid[r][c] = d;
    cands[r][c] = 0;
    const bit = 1 << d;
    for (let i = 0; i < 9; i++) {
      cands[r][i] &= ~bit;
      cands[i][c] &= ~bit;
    }
    const br = Math.floor(r / 3) * 3;
    const bc = Math.floor(c / 3) * 3;
    for (let dr = 0; dr < 3; dr++) {
      for (let dc = 0; dc < 3; dc++) {
        cands[br + dr][bc + dc] &= ~bit;
      }
    }
  }

  recomputeCands();

  let maxLevel = 1;
  let steps = 0;

  while (true) {
    let unfilled = 0;
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (grid[r][c] === 0) unfilled++;
      }
    }
    if (unfilled === 0) break;

    let progressed = false;

    // Level 1: Naked Single
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const m = cands[r][c];
        if (grid[r][c] === 0 && m !== 0 && (m & (m - 1)) === 0) {
          const d = BIT_TO_DIGIT[m];
          placeDigit(r, c, d);
          progressed = true;
          steps++;
        }
      }
    }
    if (progressed) continue;

    // Level 2: Hidden Single
    for (const unit of UNITS) {
      for (let d = 1; d <= 9; d++) {
        const bit = 1 << d;
        let spot = null;
        let count = 0;
        for (const [r, c] of unit) {
          if (grid[r][c] === 0 && (cands[r][c] & bit)) {
            spot = [r, c];
            count++;
            if (count > 1) break;
          }
        }
        if (count === 1 && spot) {
          placeDigit(spot[0], spot[1], d);
          maxLevel = Math.max(maxLevel, 2);
          progressed = true;
          steps++;
        }
      }
    }
    if (progressed) continue;

    // Level 3: Pointing / Claiming + Naked Pairs
    // Pointing from boxes into rows/cols
    for (let br = 0; br < 3; br++) {
      for (let bc = 0; bc < 3; bc++) {
        for (let d = 1; d <= 9; d++) {
          const bit = 1 << d;
          let rowMask = 0;
          let colMask = 0;
          let cnt = 0;
          for (let dr = 0; dr < 3; dr++) {
            for (let dc = 0; dc < 3; dc++) {
              const r = br * 3 + dr;
              const c = bc * 3 + dc;
              if (grid[r][c] === 0 && (cands[r][c] & bit)) {
                rowMask |= 1 << r;
                colMask |= 1 << c;
                cnt++;
              }
            }
          }
          if (cnt >= 2 && (rowMask & (rowMask - 1)) === 0) {
            const targetR = bitIndex(rowMask);
            for (let c = 0; c < 9; c++) {
              if (Math.floor(c / 3) !== bc && (cands[targetR][c] & bit)) {
                cands[targetR][c] &= ~bit;
                maxLevel = Math.max(maxLevel, 3);
                progressed = true;
              }
            }
          }
          if (cnt >= 2 && (colMask & (colMask - 1)) === 0) {
            const targetC = bitIndex(colMask);
            for (let r = 0; r < 9; r++) {
              if (Math.floor(r / 3) !== br && (cands[r][targetC] & bit)) {
                cands[r][targetC] &= ~bit;
                maxLevel = Math.max(maxLevel, 3);
                progressed = true;
              }
            }
          }
        }
      }
    }

    // Naked Pairs in units
    for (const unit of UNITS) {
      const pairs = new Map();
      for (let i = 0; i < unit.length; i++) {
        const [r, c] = unit[i];
        const m = cands[r][c];
        if (grid[r][c] === 0 && popcount(m) === 2) {
          if (!pairs.has(m)) pairs.set(m, []);
          pairs.get(m).push(i);
        }
      }
      for (const [pairMask, indices] of pairs.entries()) {
        if (indices.length === 2) {
          for (let i = 0; i < unit.length; i++) {
            if (indices.includes(i)) continue;
            const [r, c] = unit[i];
            if (grid[r][c] === 0 && (cands[r][c] & pairMask)) {
              cands[r][c] &= ~pairMask;
              maxLevel = Math.max(maxLevel, 3);
              progressed = true;
            }
          }
        }
      }
    }

    // Claiming (Box-Line Reduction: row/col candidates confined to a single box)
    for (let d = 1; d <= 9; d++) {
      const bit = 1 << d;
      for (let r = 0; r < 9; r++) {
        let boxColMask = 0;
        let cnt = 0;
        for (let c = 0; c < 9; c++) {
          if (grid[r][c] === 0 && (cands[r][c] & bit)) {
            boxColMask |= 1 << Math.floor(c / 3);
            cnt++;
          }
        }
        if (cnt >= 2 && (boxColMask & (boxColMask - 1)) === 0) {
          const targetBc = bitIndex(boxColMask);
          const br = Math.floor(r / 3);
          for (let dr = 0; dr < 3; dr++) {
            const rr = br * 3 + dr;
            if (rr === r) continue;
            for (let dc = 0; dc < 3; dc++) {
              const cc = targetBc * 3 + dc;
              if (grid[rr][cc] === 0 && (cands[rr][cc] & bit)) {
                cands[rr][cc] &= ~bit;
                maxLevel = Math.max(maxLevel, 3);
                progressed = true;
              }
            }
          }
        }
      }
      for (let c = 0; c < 9; c++) {
        let boxRowMask = 0;
        let cnt = 0;
        for (let r = 0; r < 9; r++) {
          if (grid[r][c] === 0 && (cands[r][c] & bit)) {
            boxRowMask |= 1 << Math.floor(r / 3);
            cnt++;
          }
        }
        if (cnt >= 2 && (boxRowMask & (boxRowMask - 1)) === 0) {
          const targetBr = bitIndex(boxRowMask);
          const bc = Math.floor(c / 3);
          for (let dr = 0; dr < 3; dr++) {
            const rr = targetBr * 3 + dr;
            for (let dc = 0; dc < 3; dc++) {
              const cc = bc * 3 + dc;
              if (cc === c) continue;
              if (grid[rr][cc] === 0 && (cands[rr][cc] & bit)) {
                cands[rr][cc] &= ~bit;
                maxLevel = Math.max(maxLevel, 3);
                progressed = true;
              }
            }
          }
        }
      }
    }
    if (progressed) continue;

    // Level 4: Hidden Pairs, Naked Triples & X-Wing (rows + cols)
    for (const unit of UNITS) {
      const digitCells = Array.from({ length: 10 }, () => []);
      for (let i = 0; i < unit.length; i++) {
        const [r, c] = unit[i];
        if (grid[r][c] !== 0) continue;
        for (let d = 1; d <= 9; d++) {
          if (cands[r][c] & (1 << d)) digitCells[d].push(i);
        }
      }
      for (let d1 = 1; d1 <= 8; d1++) {
        if (digitCells[d1].length !== 2) continue;
        for (let d2 = d1 + 1; d2 <= 9; d2++) {
          if (
            digitCells[d2].length === 2 &&
            digitCells[d1][0] === digitCells[d2][0] &&
            digitCells[d1][1] === digitCells[d2][1]
          ) {
            const pairMask = (1 << d1) | (1 << d2);
            for (const idx of digitCells[d1]) {
              const [r, c] = unit[idx];
              if ((cands[r][c] & ~pairMask) !== 0) {
                cands[r][c] &= pairMask;
                maxLevel = Math.max(maxLevel, 4);
                progressed = true;
              }
            }
          }
        }
      }
    }

    // Naked Triples in units
    for (const unit of UNITS) {
      const tripleCands = [];
      for (let i = 0; i < unit.length; i++) {
        const [r, c] = unit[i];
        const m = cands[r][c];
        const cnt = popcount(m);
        if (grid[r][c] === 0 && (cnt === 2 || cnt === 3)) {
          tripleCands.push({ idx: i, mask: m });
        }
      }
      for (let a = 0; a < tripleCands.length; a++) {
        for (let b = a + 1; b < tripleCands.length; b++) {
          const ab = tripleCands[a].mask | tripleCands[b].mask;
          if (popcount(ab) > 3) continue;
          for (let c = b + 1; c < tripleCands.length; c++) {
            const unionMask = ab | tripleCands[c].mask;
            if (popcount(unionMask) === 3) {
              const i1 = tripleCands[a].idx;
              const i2 = tripleCands[b].idx;
              const i3 = tripleCands[c].idx;
              for (let i = 0; i < unit.length; i++) {
                if (i === i1 || i === i2 || i === i3) continue;
                const [r, col] = unit[i];
                if (grid[r][col] === 0 && (cands[r][col] & unionMask)) {
                  cands[r][col] &= ~unionMask;
                  maxLevel = Math.max(maxLevel, 4);
                  progressed = true;
                }
              }
            }
          }
        }
      }
    }

    // X-Wing across rows & columns
    for (let d = 1; d <= 9; d++) {
      const bit = 1 << d;
      const rowCols = [];
      for (let r = 0; r < 9; r++) {
        const colsFound = [];
        for (let c = 0; c < 9; c++) {
          if (grid[r][c] === 0 && (cands[r][c] & bit)) colsFound.push(c);
        }
        if (colsFound.length === 2) rowCols.push([r, colsFound[0], colsFound[1]]);
      }
      for (let i = 0; i < rowCols.length; i++) {
        for (let j = i + 1; j < rowCols.length; j++) {
          if (rowCols[i][1] === rowCols[j][1] && rowCols[i][2] === rowCols[j][2]) {
            const r1 = rowCols[i][0];
            const r2 = rowCols[j][0];
            const c1 = rowCols[i][1];
            const c2 = rowCols[i][2];
            for (let r = 0; r < 9; r++) {
              if (r === r1 || r === r2) continue;
              if (cands[r][c1] & bit) {
                cands[r][c1] &= ~bit;
                maxLevel = Math.max(maxLevel, 4);
                progressed = true;
              }
              if (cands[r][c2] & bit) {
                cands[r][c2] &= ~bit;
                maxLevel = Math.max(maxLevel, 4);
                progressed = true;
              }
            }
          }
        }
      }

      const colRows = [];
      for (let c = 0; c < 9; c++) {
        const rowsFound = [];
        for (let r = 0; r < 9; r++) {
          if (grid[r][c] === 0 && (cands[r][c] & bit)) rowsFound.push(r);
        }
        if (rowsFound.length === 2) colRows.push([c, rowsFound[0], rowsFound[1]]);
      }
      for (let i = 0; i < colRows.length; i++) {
        for (let j = i + 1; j < colRows.length; j++) {
          if (colRows[i][1] === colRows[j][1] && colRows[i][2] === colRows[j][2]) {
            const c1 = colRows[i][0];
            const c2 = colRows[j][0];
            const r1 = colRows[i][1];
            const r2 = colRows[i][2];
            for (let c = 0; c < 9; c++) {
              if (c === c1 || c === c2) continue;
              if (cands[r1][c] & bit) {
                cands[r1][c] &= ~bit;
                maxLevel = Math.max(maxLevel, 4);
                progressed = true;
              }
              if (cands[r2][c] & bit) {
                cands[r2][c] &= ~bit;
                maxLevel = Math.max(maxLevel, 4);
                progressed = true;
              }
            }
          }
        }
      }
    }
    if (progressed) continue;

    // Level 5: Hidden Triples, XY-Wing & Swordfish
    // Hidden Triples in units
    for (const unit of UNITS) {
      const digitMaskInUnit = new Int32Array(10);
      for (let i = 0; i < unit.length; i++) {
        const [r, c] = unit[i];
        if (grid[r][c] !== 0) continue;
        const m = cands[r][c];
        for (let d = 1; d <= 9; d++) {
          if (m & (1 << d)) digitMaskInUnit[d] |= 1 << i;
        }
      }
      const candDigits = [];
      for (let d = 1; d <= 9; d++) {
        const cnt = popcount(digitMaskInUnit[d]);
        if (cnt >= 2 && cnt <= 3) candDigits.push(d);
      }
      for (let a = 0; a < candDigits.length; a++) {
        for (let b = a + 1; b < candDigits.length; b++) {
          const abPos = digitMaskInUnit[candDigits[a]] | digitMaskInUnit[candDigits[b]];
          if (popcount(abPos) > 3) continue;
          for (let c = b + 1; c < candDigits.length; c++) {
            const unionPos = abPos | digitMaskInUnit[candDigits[c]];
            if (popcount(unionPos) === 3) {
              const keepMask = (1 << candDigits[a]) | (1 << candDigits[b]) | (1 << candDigits[c]);
              for (let i = 0; i < unit.length; i++) {
                if ((unionPos & (1 << i)) === 0) continue;
                const [r, col] = unit[i];
                if ((cands[r][col] & ~keepMask) !== 0) {
                  cands[r][col] &= keepMask;
                  maxLevel = Math.max(maxLevel, 5);
                  progressed = true;
                }
              }
            }
          }
        }
      }
    }

    // XY-Wing (bivalue pivot XZ/YZ wings eliminate Z from common peers)
    const bivalues = [];
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (grid[r][c] === 0 && popcount(cands[r][c]) === 2) {
          bivalues.push({ r, c, box: boxIndex(r, c), mask: cands[r][c] });
        }
      }
    }
    const seesCell = (a, b) =>
      (a.r !== b.r || a.c !== b.c) && (a.r === b.r || a.c === b.c || a.box === b.box);

    for (let p = 0; p < bivalues.length; p++) {
      const pivot = bivalues[p];
      const [x, y] = maskToDigits(pivot.mask);
      const xBit = 1 << x;
      const yBit = 1 << y;

      const xWings = [];
      const yWings = [];
      for (let w = 0; w < bivalues.length; w++) {
        if (w === p) continue;
        const wing = bivalues[w];
        if (!seesCell(pivot, wing)) continue;
        if ((wing.mask & xBit) && !(wing.mask & yBit)) xWings.push(wing);
        else if ((wing.mask & yBit) && !(wing.mask & xBit)) yWings.push(wing);
      }

      for (const wx of xWings) {
        const zBit = wx.mask & ~xBit;
        for (const wy of yWings) {
          if ((wy.mask & ~yBit) !== zBit) continue;
          // Eliminate zBit from any unsolved cell seeing both wx and wy
          for (let r = 0; r < 9; r++) {
            for (let c = 0; c < 9; c++) {
              if (grid[r][c] !== 0 || !(cands[r][c] & zBit)) continue;
              const target = { r, c, box: boxIndex(r, c) };
              if (seesCell(target, wx) && seesCell(target, wy)) {
                cands[r][c] &= ~zBit;
                maxLevel = Math.max(maxLevel, 5);
                progressed = true;
              }
            }
          }
        }
      }
    }

    // Swordfish across rows & columns
    for (let d = 1; d <= 9; d++) {
      const bit = 1 << d;
      const rowMasks = [];
      for (let r = 0; r < 9; r++) {
        let colMask = 0;
        for (let c = 0; c < 9; c++) {
          if (grid[r][c] === 0 && (cands[r][c] & bit)) colMask |= 1 << c;
        }
        const cnt = popcount(colMask);
        if (cnt >= 2 && cnt <= 3) rowMasks.push({ r, colMask });
      }
      for (let i = 0; i < rowMasks.length; i++) {
        for (let j = i + 1; j < rowMasks.length; j++) {
          const ab = rowMasks[i].colMask | rowMasks[j].colMask;
          if (popcount(ab) > 3) continue;
          for (let k = j + 1; k < rowMasks.length; k++) {
            const unionCols = ab | rowMasks[k].colMask;
            if (popcount(unionCols) === 3) {
              const r1 = rowMasks[i].r;
              const r2 = rowMasks[j].r;
              const r3 = rowMasks[k].r;
              for (let r = 0; r < 9; r++) {
                if (r === r1 || r === r2 || r === r3) continue;
                for (let c = 0; c < 9; c++) {
                  if ((unionCols & (1 << c)) && grid[r][c] === 0 && (cands[r][c] & bit)) {
                    cands[r][c] &= ~bit;
                    maxLevel = Math.max(maxLevel, 5);
                    progressed = true;
                  }
                }
              }
            }
          }
        }
      }

      const colMasks = [];
      for (let c = 0; c < 9; c++) {
        let rowMask = 0;
        for (let r = 0; r < 9; r++) {
          if (grid[r][c] === 0 && (cands[r][c] & bit)) rowMask |= 1 << r;
        }
        const cnt = popcount(rowMask);
        if (cnt >= 2 && cnt <= 3) colMasks.push({ c, rowMask });
      }
      for (let i = 0; i < colMasks.length; i++) {
        for (let j = i + 1; j < colMasks.length; j++) {
          const ab = colMasks[i].rowMask | colMasks[j].rowMask;
          if (popcount(ab) > 3) continue;
          for (let k = j + 1; k < colMasks.length; k++) {
            const unionRows = ab | colMasks[k].rowMask;
            if (popcount(unionRows) === 3) {
              const c1 = colMasks[i].c;
              const c2 = colMasks[j].c;
              const c3 = colMasks[k].c;
              for (let c = 0; c < 9; c++) {
                if (c === c1 || c === c2 || c === c3) continue;
                for (let r = 0; r < 9; r++) {
                  if ((unionRows & (1 << r)) && grid[r][c] === 0 && (cands[r][c] & bit)) {
                    cands[r][c] &= ~bit;
                    maxLevel = Math.max(maxLevel, 5);
                    progressed = true;
                  }
                }
              }
            }
          }
        }
      }
    }
    if (progressed) continue;

    // Stuck: requires Level 6 (forcing chains / backtracking)
    maxLevel = 6;
    return {
      clueCount,
      maxLevel,
      steps,
      unfilledAfterLogic: unfilled,
    };
  }

  return {
    clueCount,
    maxLevel,
    steps,
    unfilledAfterLogic: 0,
  };
}

const STAR_PROFILES = {
  1: { minClues: 43, maxClues: 47, minTech: 1, maxTech: 2, asymmetric: false, minStuckCells: 0 },
  2: { minClues: 36, maxClues: 40, minTech: 2, maxTech: 3, asymmetric: false, minStuckCells: 0 },
  3: { minClues: 31, maxClues: 35, minTech: 2, maxTech: 4, asymmetric: false, minStuckCells: 0 },
  4: { minClues: 27, maxClues: 30, minTech: 3, maxTech: 6, asymmetric: false, minStuckCells: 0 },
  5: { minClues: 22, maxClues: 26, minTech: 4, maxTech: 6, asymmetric: false, minStuckCells: 0 },
  6: { minClues: 19, maxClues: 22, minTech: 6, maxTech: 6, asymmetric: true, minStuckCells: 44 },
};

/**
 * Generates a unique-solution Sudoku puzzle matching the target star tier (1..6).
 */
export function generatePuzzleForStar(star, rng = Math.random) {
  const profile = STAR_PROFILES[star] || STAR_PROFILES[1];
  const targetClues =
    profile.minClues + Math.floor(rng() * (profile.maxClues - profile.minClues + 1));

  let bestCandidate = null;
  let bestScore = Infinity;

  const maxAttempts = star >= 6 ? 36 : star >= 4 ? 28 : 16;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const solution = generateFullBoard(rng);
    const puzzle = cloneBoard(solution);
    let clues = 81;

    if (profile.asymmetric) {
      // Single-cell digging allows reaching sparse 18..21 clue grandmaster boards
      const allCells = [];
      for (let r = 0; r < 9; r++) {
        for (let c = 0; c < 9; c++) {
          allCells.push([r, c]);
        }
      }
      const order = shuffleArray(allCells, rng);
      for (const [r, c] of order) {
        if (clues <= targetClues) break;
        const backup = puzzle[r][c];
        if (backup === 0) continue;
        puzzle[r][c] = 0;
        if (countSolutions(puzzle, 2) === 1) {
          clues -= 1;
        } else {
          puzzle[r][c] = backup;
        }
      }
    } else {
      // 180-degree rotationally symmetric digging pairs
      const pairs = [];
      for (let r = 0; r <= 4; r++) {
        const maxC = r === 4 ? 4 : 8;
        for (let c = 0; c <= maxC; c++) {
          if (r === 4 && c === 4) {
            pairs.push([[4, 4]]);
          } else {
            pairs.push([
              [r, c],
              [8 - r, 8 - c],
            ]);
          }
        }
      }
      const order = shuffleArray(pairs, rng);

      for (const group of order) {
        if (clues <= targetClues) break;
        const backups = group.map(([r, c]) => puzzle[r][c]);
        if (backups.some((v) => v === 0)) continue;

        for (const [r, c] of group) {
          puzzle[r][c] = 0;
        }
        if (countSolutions(puzzle, 2) === 1) {
          clues -= group.length;
        } else {
          group.forEach(([r, c], idx) => {
            puzzle[r][c] = backups[idx];
          });
        }
      }
    }

    const evalRes = evaluateDifficulty(puzzle);
    const cluePenalty =
      clues < profile.minClues
        ? (profile.minClues - clues) * 4
        : clues > profile.maxClues
          ? (clues - profile.maxClues) * 4
          : 0;
    const techPenalty =
      evalRes.maxLevel < profile.minTech
        ? (profile.minTech - evalRes.maxLevel) * 10
        : evalRes.maxLevel > profile.maxTech
          ? (evalRes.maxLevel - profile.maxTech) * 10
          : 0;
    const stuckPenalty =
      profile.minStuckCells > 0 && evalRes.unfilledAfterLogic < profile.minStuckCells
        ? Math.ceil((profile.minStuckCells - evalRes.unfilledAfterLogic) / 4)
        : 0;
    const score = cluePenalty + techPenalty + stuckPenalty;

    if (score < bestScore) {
      bestScore = score;
      bestCandidate = {
        star,
        givens: puzzle,
        solution,
        clueCount: clues,
        maxLevel: evalRes.maxLevel,
        unfilledAfterLogic: evalRes.unfilledAfterLogic,
      };
    }

    if (score === 0) break;
  }

  return bestCandidate;
}

/**
 * Checks whether placing `val` at (r, c) conflicts with row, column, or 3x3 box.
 */
export function hasConflict(values, r, c, val) {
  if (!val) return false;
  for (let i = 0; i < 9; i++) {
    if (i !== c && values[r][i] === val) return true;
    if (i !== r && values[i][c] === val) return true;
  }
  const br = Math.floor(r / 3) * 3;
  const bc = Math.floor(c / 3) * 3;
  for (let dr = 0; dr < 3; dr++) {
    for (let dc = 0; dc < 3; dc++) {
      const rr = br + dr;
      const cc = bc + dc;
      if ((rr !== r || cc !== c) && values[rr][cc] === val) return true;
    }
  }
  return false;
}

/**
 * Computes valid candidate digits (1..9) for cell (r, c) given current board `values`.
 * Excludes digits already confirmed in row r, col c, or the 3x3 box (ignoring (r, c) itself).
 */
export function getValidCandidates(values, r, c) {
  const used = new Set();
  for (let i = 0; i < 9; i++) {
    if (i !== c && values[r][i] !== 0) used.add(values[r][i]);
    if (i !== r && values[i][c] !== 0) used.add(values[i][c]);
  }
  const br = Math.floor(r / 3) * 3;
  const bc = Math.floor(c / 3) * 3;
  for (let dr = 0; dr < 3; dr++) {
    for (let dc = 0; dc < 3; dc++) {
      const rr = br + dr;
      const cc = bc + dc;
      if ((rr !== r || cc !== c) && values[rr][cc] !== 0) {
        used.add(values[rr][cc]);
      }
    }
  }
  const valid = new Set();
  for (let d = 1; d <= 9; d++) {
    if (!used.has(d)) valid.add(d);
  }
  return valid;
}

/**
 * Computes all valid candidate arrays for every unconfirmed cell (values[r][c] === 0).
 */
export function computeAllCandidates(values) {
  return Array.from({ length: 9 }, (_, r) =>
    Array.from({ length: 9 }, (_, c) => {
      if (values[r][c] !== 0) return [];
      return Array.from(getValidCandidates(values, r, c));
    })
  );
}

/**
 * Returns true if every cell has 1..9 and zero conflicts.
 */
export function isBoardSolved(values) {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const v = values[r][c];
      if (v < 1 || v > 9 || hasConflict(values, r, c, v)) {
        return false;
      }
    }
  }
  return true;
}
