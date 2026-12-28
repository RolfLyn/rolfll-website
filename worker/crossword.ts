import { id, isObject, list, Problem, text } from './json-checks';

// A crossword that opens at a set moment. The puzzle and every word around it live in KV, never in this repo.

export interface Clue { n: number; clue: string; row: number; col: number; length: number }

export interface Crossword {
  id: string;
  /** The moment it opens, as a UTC time like 2026-01-31T12:00:00Z. */
  opens: string;
  /** What she sees while it is shut: nothing here should give the present away. */
  shut: { title: string; line: string; note?: string };
  title: string;
  by?: string;
  note?: string;
  /** Shown when every square is right. */
  done: string;
  /** Rows of capital letters, with # for a black square. */
  grid: string[];
  shaded: [number, number][];
  across: Clue[];
  down: Clue[];
}

const MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

type Slot = Omit<Clue, 'clue'>;

/** Every word in the grid with its number, by the usual numbering. */
export function slots(grid: string[]): { across: Slot[]; down: Slot[] } {
  const open = (r: number, c: number) => grid[r]?.[c] !== undefined && grid[r][c] !== '#';
  const across: Slot[] = [];
  const down: Slot[] = [];
  let n = 0;
  grid.forEach((line, row) => [...line].forEach((_, col) => {
    if (!open(row, col)) return;
    const a = !open(row, col - 1) && open(row, col + 1);
    const d = !open(row - 1, col) && open(row + 1, col);
    if (!a && !d) return;
    n++;
    const run = (dr: number, dc: number) => { let i = 0; while (open(row + dr * i, col + dc * i)) i++; return i; };
    if (a) across.push({ n, row, col, length: run(0, 1) });
    if (d) down.push({ n, row, col, length: run(1, 0) });
  }));
  return { across, down };
}

function clues(v: unknown, found: Slot[], where: string): Clue[] {
  const given = list(v, 200, where);
  if (given.length !== found.length) throw new Problem(`${where} needs ${found.length} clues, one for each word in the grid.`);
  return found.map((slot, i) => {
    const pair = given[i];
    if (!Array.isArray(pair) || pair[0] !== slot.n) throw new Problem(`${where} clue ${i + 1} should be number ${slot.n}.`);
    return { ...slot, clue: text(pair[1], 300, `${where} ${slot.n}`)! };
  });
}

/** Clues are stored as [number, clue] in order; where each word sits is worked out from the grid. */
export function checkCrossword(v: unknown): Crossword {
  if (!isObject(v)) throw new Problem('The crossword must be an object.');
  if (typeof v.opens !== 'string' || !MOMENT.test(v.opens) || Number.isNaN(Date.parse(v.opens))) {
    throw new Problem('"opens" needs a UTC time written like 2026-01-31T12:00:00Z.');
  }
  if (!isObject(v.shut)) throw new Problem('"shut" must be an object.');
  const grid = list(v.grid, 25, 'The grid').map((row) => {
    if (typeof row !== 'string' || !/^[A-Z#]{2,25}$/.test(row)) throw new Problem('Each grid row needs capital letters and #.');
    return row;
  });
  if (grid.length < 2 || grid.some((row) => row.length !== grid[0].length)) throw new Problem('The grid rows must be equally long.');
  const shaded = list(v.shaded, 625, 'The shaded squares').map((s): [number, number] => {
    if (!Array.isArray(s) || !/[A-Z]/.test(grid[s[0]]?.[s[1]] ?? '')) throw new Problem('A shaded square is not a letter in the grid.');
    return [s[0], s[1]];
  });
  const found = slots(grid);
  return {
    id: id(v.id, 'The crossword', 40),
    opens: v.opens,
    shut: { title: text(v.shut.title, 80, 'The shut title')!, line: text(v.shut.line, 200, 'The shut line')!, note: text(v.shut.note, 300, 'The shut note', true) },
    title: text(v.title, 80, 'The title')!,
    by: text(v.by, 300, 'The byline', true),
    note: text(v.note, 600, 'The note', true),
    done: text(v.done, 600, 'The ending')!,
    grid, shaded,
    across: clues(v.across, found.across, 'Across'),
    down: clues(v.down, found.down, 'Down'),
  };
}

export function parseCrossword(raw: string | null): Crossword | null {
  return raw === null ? null : checkCrossword(JSON.parse(raw));
}

export const opensIn = (c: Crossword, now: Date): number => Date.parse(c.opens) - now.getTime();

// Her letters, kept on the server so they follow her whichever way she opens the page.
// Rows like the grid's, with a capital letter or . on each open square and # on each black one.
export interface Progress { at: string; rows: string[] }

export function checkProgress(letters: string, c: Crossword): string[] {
  const rows = letters.split('|');
  if (rows.length !== c.grid.length) throw new Problem('The letters do not fit the grid.');
  rows.forEach((row, r) => {
    if (row.length !== c.grid[r].length) throw new Problem('The letters do not fit the grid.');
    [...row].forEach((ch, col) => {
      const black = c.grid[r][col] === '#';
      if (black ? ch !== '#' : !/^[A-Z.]$/.test(ch)) throw new Problem('The letters do not fit the grid.');
    });
  });
  return rows;
}

/** Null when nothing is kept, it can't be read, or it belongs to another crossword. */
export function parseProgress(raw: string | null, c: Crossword): Progress | null {
  if (raw === null) return null;
  try {
    const v = JSON.parse(raw);
    if (!isObject(v) || v.id !== c.id || typeof v.at !== 'string' || !Array.isArray(v.rows)) return null;
    return { at: v.at, rows: checkProgress(v.rows.join('|'), c) };
  } catch {
    return null;
  }
}
