import './style.css';
import { LEVELS } from '../contract/levels';
import type { Direction, GameState } from '../contract/types';
import { isWon, parseLevel, reset, step, undo } from './index';

function getSelectedLevelIndex(): number {
  const params = new URLSearchParams(window.location.search);
  const val = params.get('level');
  if (!val) return 0;
  const n = parseInt(val, 10);
  if (isNaN(n) || String(n) !== val.trim() || n < 1 || n > LEVELS.length) {
    return 0;
  }
  return n - 1;
}

const app = document.getElementById('app');
if (!app) {
  throw new Error('#app element not found');
}

const levelIndex = getSelectedLevelIndex();
const levelDef = LEVELS[levelIndex];
let state: GameState = parseLevel(levelDef.xsb);

// Create container elements
const controlsInfo = document.createElement('div');
controlsInfo.className = 'controls-info';

const movesWrap = document.createElement('div');
movesWrap.append('Moves: ');
const moveCountEl = document.createElement('span');
moveCountEl.setAttribute('data-testid', 'move-count');
moveCountEl.textContent = '0';
movesWrap.appendChild(moveCountEl);

const pushesWrap = document.createElement('div');
pushesWrap.append('Pushes: ');
const pushCountEl = document.createElement('span');
pushCountEl.setAttribute('data-testid', 'push-count');
pushCountEl.textContent = '0';
pushesWrap.appendChild(pushCountEl);

controlsInfo.appendChild(movesWrap);
controlsInfo.appendChild(pushesWrap);

const winContainer = document.createElement('div');
winContainer.className = 'win-container';

const board = document.createElement('div');
board.setAttribute('data-testid', 'board');
board.className = 'board';
board.style.gridTemplateColumns = `repeat(${state.width}, 44px)`;

const cells: HTMLElement[][] = [];
for (let r = 0; r < state.height; r++) {
  const rowCells: HTMLElement[] = [];
  for (let c = 0; c < state.width; c++) {
    const cell = document.createElement('div');
    cell.setAttribute('data-testid', `cell-${r}-${c}`);
    cell.className = 'cell';
    board.appendChild(cell);
    rowCells.push(cell);
  }
  cells.push(rowCells);
}

app.appendChild(controlsInfo);
app.appendChild(winContainer);
app.appendChild(board);

function render(): void {
  moveCountEl.textContent = String(state.moves);
  pushCountEl.textContent = String(state.pushes);

  const won = isWon(state);
  const existingWinMessage = winContainer.querySelector(
    '[data-testid="win-message"]'
  );

  if (won) {
    if (!existingWinMessage) {
      const winMessage = document.createElement('div');
      winMessage.setAttribute('data-testid', 'win-message');
      winMessage.className = 'win-message';
      winMessage.textContent = 'Solved!';
      winContainer.appendChild(winMessage);
    }
  } else {
    if (existingWinMessage) {
      existingWinMessage.remove();
    }
  }

  const wallSet = new Set(state.walls.map((w) => `${w.row},${w.col}`));
  const goalSet = new Set(state.goals.map((g) => `${g.row},${g.col}`));
  const boxSet = new Set(state.boxes.map((b) => `${b.row},${b.col}`));
  const playerKey = `${state.player.row},${state.player.col}`;

  for (let r = 0; r < state.height; r++) {
    for (let c = 0; c < state.width; c++) {
      const key = `${r},${c}`;
      let kind: string;
      if (wallSet.has(key)) {
        kind = 'wall';
      } else if (playerKey === key) {
        kind = goalSet.has(key) ? 'player-on-goal' : 'player';
      } else if (boxSet.has(key)) {
        kind = goalSet.has(key) ? 'box-on-goal' : 'box';
      } else if (goalSet.has(key)) {
        kind = 'goal';
      } else {
        kind = 'floor';
      }
      cells[r][c].setAttribute('data-kind', kind);
    }
  }
}

document.addEventListener('keydown', (e: KeyboardEvent) => {
  const key = e.key;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) {
    e.preventDefault();
  }

  const lower = key.toLowerCase();
  if (lower === 'u') {
    state = undo(state);
    render();
    return;
  }

  if (lower === 'r') {
    state = reset(state);
    render();
    return;
  }

  if (isWon(state)) {
    return;
  }

  let dir: Direction | null = null;
  if (key === 'ArrowUp' || lower === 'w') dir = 'up';
  else if (key === 'ArrowDown' || lower === 's') dir = 'down';
  else if (key === 'ArrowLeft' || lower === 'a') dir = 'left';
  else if (key === 'ArrowRight' || lower === 'd') dir = 'right';

  if (dir) {
    state = step(state, dir);
    render();
  }
});

render();
