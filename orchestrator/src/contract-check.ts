// Private reference used only to validate the bundled levels before agents run. Never exposed to agents.
import { pathToFileURL } from 'node:url';
import { LEVELS } from '../../game/contract/levels.js';

type Cell = { wall: boolean; goal: boolean };
const DIRS: Record<string, [number, number]> = { u: [-1, 0], d: [1, 0], l: [0, -1], r: [0, 1] };

function parse(xsb: string) {
  const lines = xsb.replace(/\r\n/g, '\n').split('\n');
  while (lines.length && lines[0].trim() === '') lines.shift();
  while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
  const width = Math.max(...lines.map((l) => l.length));
  const grid: Cell[][] = [];
  const boxes = new Set<string>();
  let player: [number, number] | undefined;
  let players = 0;
  let goals = 0;
  lines.forEach((line, r) => {
    grid.push([]);
    for (let c = 0; c < width; c++) {
      const ch = line[c] ?? ' ';
      if (!'# @+$*.'.includes(ch)) throw new Error(`unknown char ${JSON.stringify(ch)} at ${r},${c}`);
      const goal = '+*.'.includes(ch);
      grid[r].push({ wall: ch === '#', goal });
      if (goal) goals++;
      if ('$*'.includes(ch)) boxes.add(`${r},${c}`);
      if ('@+'.includes(ch)) {
        player = [r, c];
        players++;
      }
    }
  });
  if (players !== 1 || !player) throw new Error(`expected 1 player, found ${players}`);
  if (boxes.size === 0 || boxes.size !== goals) throw new Error(`boxes ${boxes.size} vs goals ${goals}`);
  return { grid, boxes, player, height: lines.length, width };
}

export function checkLevels(): string[] {
  const errors: string[] = [];
  LEVELS.forEach((level, i) => {
    const tag = `level ${i + 1} (${level.name})`;
    try {
      const { grid, boxes, player, height, width } = parse(level.xsb);
      const free = (r: number, c: number) => r >= 0 && c >= 0 && r < height && c < width && !grid[r][c].wall;
      const won = () => [...boxes].every((k) => {
        const [r, c] = k.split(',').map(Number);
        return grid[r][c].goal;
      });
      if (won()) errors.push(`${tag}: already solved at start`);
      let [pr, pc] = player;
      let pushes = 0;
      [...level.solution].forEach((ch, idx) => {
        const [dr, dc] = DIRS[ch.toLowerCase()];
        const isPush = ch !== ch.toLowerCase();
        const [nr, nc] = [pr + dr, pc + dc];
        if (won()) throw new Error(`won before letter ${idx + 1}`);
        if (!free(nr, nc)) throw new Error(`letter ${idx + 1} '${ch}' walks into a wall`);
        const hasBox = boxes.has(`${nr},${nc}`);
        if (hasBox !== isPush) throw new Error(`letter ${idx + 1} '${ch}' ${hasBox ? 'pushes' : 'does not push'}`);
        if (hasBox) {
          const [br, bc] = [nr + dr, nc + dc];
          if (!free(br, bc) || boxes.has(`${br},${bc}`)) throw new Error(`letter ${idx + 1} '${ch}' push is blocked`);
          boxes.delete(`${nr},${nc}`);
          boxes.add(`${br},${bc}`);
          pushes++;
        }
        [pr, pc] = [nr, nc];
      });
      if (!won()) errors.push(`${tag}: not solved after replay`);
      const expectedPushes = [...level.solution].filter((ch) => ch !== ch.toLowerCase()).length;
      if (pushes !== expectedPushes) errors.push(`${tag}: pushes ${pushes} != ${expectedPushes}`);
    } catch (err) {
      errors.push(`${tag}: ${(err as Error).message}`);
    }
  });
  return errors;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const errors = checkLevels();
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exit(1);
  }
  console.log(`contract OK: ${LEVELS.length} levels replay to a win`);
}
