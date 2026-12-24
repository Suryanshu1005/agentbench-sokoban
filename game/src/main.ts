import '@fontsource-variable/fraunces/full.css';
import '@fontsource-variable/fraunces/full-italic.css';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './style.css';
import { LEVELS } from '../contract/levels';
import type { Direction, GameState } from '../contract/types';
import { isWon, parseLevel, reset, step, undo } from './index';
import { createStage, reachableCells } from './stage';

const arrow = (deg: number) =>
  `<svg viewBox="0 0 24 24" class="size-4" style="rotate:${deg}deg" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>`;

function getSelectedLevelIndex(): number {
  const params = new URLSearchParams(window.location.search);
  const value = params.get('level');
  if (!value) return 0;
  const levelNumber = Number(value);
  if (!Number.isInteger(levelNumber) || String(levelNumber) !== value.trim()) return 0;
  if (levelNumber < 1 || levelNumber > LEVELS.length) return 0;
  return levelNumber - 1;
}

const app = document.getElementById('app');
if (!app) throw new Error('#app element not found');

const levelIndex = getSelectedLevelIndex();
const levelDef = LEVELS[levelIndex];
let state: GameState = parseLevel(levelDef.xsb);
const isLastLevel = levelIndex === LEVELS.length - 1;
let movingDirection: Direction | null = null;
let facing: Direction | null = null;
let movementAnimationTimer: number | undefined;

const pad = (n: number) => String(n).padStart(2, '0');
const levelChips = LEVELS.map((level, i) => {
  const current = i === levelIndex;
  const tone = current ? 'bg-ink text-paper' : 'text-ink-soft hover:bg-base-200 hover:text-ink';
  return `<a href="?level=${i + 1}" title="${level.name}" ${current ? 'aria-current="page"' : ''}
    class="grid h-8 min-w-8 place-items-center rounded-full px-2 font-mono text-xs transition-colors ${tone}">${pad(i + 1)}</a>`;
}).join('');

const padButton = 'btn btn-square border-line bg-base-200 text-ink shadow-none hover:border-ink hover:bg-surface';
const sideButton = 'btn justify-between rounded-xl border-line bg-surface font-medium shadow-none hover:border-ink';

app.innerHTML = `
<div class="mx-auto flex min-h-screen max-w-[1240px] flex-col px-5 sm:px-8">
  <header class="flex flex-wrap items-center justify-between gap-4 py-6">
    <a href="?level=1" class="flex items-center gap-3">
      <span class="grid size-9 place-items-center rounded-[10px] bg-ink text-paper">
        <svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 20 20 4"/></svg>
      </span>
      <span class="font-display text-[26px] leading-none tracking-tight">Sokoban</span>
      <span class="hidden rounded-full border border-line px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft sm:inline">AgentBench</span>
    </a>
    <nav aria-label="Levels" class="flex items-center gap-1 rounded-full border border-line bg-surface/80 p-1 backdrop-blur">${levelChips}</nav>
  </header>

  <main class="grid flex-1 gap-5 pb-6 lg:grid-cols-[minmax(0,1fr)_372px]">
    <section aria-label="3D view" class="relative min-h-[460px] overflow-hidden rounded-[28px] border border-line bg-surface lg:min-h-[600px]">
      <div data-role="stage" class="absolute inset-0"></div>
      <p data-role="stage-fallback" hidden class="absolute inset-0 grid place-items-center p-8 text-center text-sm text-ink-soft">3D view is unavailable in this browser. The floor plan is fully playable.</p>

      <div class="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-6 p-6 sm:p-8">
        <div>
          <p class="font-mono text-[11px] uppercase tracking-[0.22em] text-ink-soft">Warehouse ${pad(levelIndex + 1)} / ${pad(LEVELS.length)}</p>
          <h1 data-testid="level-name" class="mt-3 font-display text-4xl leading-[0.95] tracking-tight sm:text-5xl">Level ${levelIndex + 1}<span class="sr-only">: </span><br /><em class="italic text-clay">${levelDef.name}</em></h1>
        </div>
        <dl class="flex gap-7">
          <div>
            <dt class="font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft">Moves</dt>
            <dd data-testid="move-count" class="mt-1 font-mono text-3xl tabular-nums">0</dd>
          </div>
          <div>
            <dt class="font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft">Pushes</dt>
            <dd data-testid="push-count" class="mt-1 font-mono text-3xl tabular-nums">0</dd>
          </div>
        </dl>
      </div>

      <div data-testid="end-message" hidden class="absolute inset-0 z-10 grid place-items-center bg-paper/75 p-6 backdrop-blur-[3px]">
        <div class="max-w-md text-center">
          <p class="font-mono text-[11px] uppercase tracking-[0.25em] text-clay">Campaign complete</p>
          <h2 class="mt-4 font-display text-7xl leading-none tracking-tight sm:text-8xl">The End</h2>
          <p class="mx-auto mt-4 max-w-xs text-ink-soft">Every crate is home. You cleared all ${LEVELS.length} warehouses.</p>
          <a href="?level=1" class="btn btn-outline mt-7 rounded-full px-6">Play again from level 1</a>
        </div>
      </div>

      <div data-role="toast" class="pointer-events-none absolute inset-x-4 bottom-4 z-20 flex justify-center sm:inset-x-6 sm:bottom-6"></div>
    </section>

    <aside class="flex flex-col gap-5">
      <section aria-label="Floor plan" class="rounded-[24px] border border-line bg-surface p-5">
        <div class="mb-4 flex items-center justify-between gap-3">
          <h2 class="font-mono text-[11px] uppercase tracking-[0.22em] text-ink-soft">Floor plan</h2>
          <ul class="flex items-center gap-3 text-[11px] text-ink-soft">
            <li class="flex items-center gap-1.5"><span class="size-2.5 rounded-[3px] bg-crate"></span>Crate</li>
            <li class="flex items-center gap-1.5"><span class="size-2.5 rounded-full border-2 border-clay"></span>Goal</li>
            <li class="flex items-center gap-1.5"><span class="size-2.5 rounded-[3px] bg-sage"></span>Stored</li>
          </ul>
        </div>
        <div class="grid place-items-center overflow-x-auto"><div data-testid="board" class="board"></div></div>
      </section>

      <section aria-label="Controls" class="rounded-[24px] border border-line bg-surface p-5">
        <div class="flex items-center gap-5">
          <div class="grid grid-cols-3 grid-rows-3 gap-1.5" role="group" aria-label="Movement controls">
            <button type="button" data-direction="up" aria-label="Move up" class="${padButton} col-start-2">${arrow(0)}</button>
            <button type="button" data-direction="left" aria-label="Move left" class="${padButton} col-start-1 row-start-2">${arrow(-90)}</button>
            <span class="col-start-2 row-start-2 grid place-items-center" aria-hidden="true"><span class="size-1.5 rounded-full bg-ink-soft/40"></span></span>
            <button type="button" data-direction="right" aria-label="Move right" class="${padButton} col-start-3 row-start-2">${arrow(90)}</button>
            <button type="button" data-direction="down" aria-label="Move down" class="${padButton} col-start-2 row-start-3">${arrow(180)}</button>
          </div>
          <div class="flex flex-1 flex-col gap-2">
            <button type="button" data-testid="undo-button" class="${sideButton}">Undo <kbd class="kbd kbd-sm">U</kbd></button>
            <button type="button" data-testid="restart-button" class="${sideButton}">Restart <kbd class="kbd kbd-sm">R</kbd></button>
          </div>
        </div>
        <div class="mt-5 grid grid-cols-2 gap-2 border-t border-line pt-5">
          <button type="button" data-testid="previous-button" class="btn rounded-full border-line bg-surface font-medium shadow-none hover:border-ink">${arrow(-90)} Previous</button>
          <button type="button" data-testid="next-button" class="btn btn-primary rounded-full font-medium shadow-none"></button>
        </div>
      </section>

      <p class="px-1 text-xs leading-relaxed text-ink-soft">
        Walk with the arrow keys or <kbd class="kbd kbd-xs">W</kbd> <kbd class="kbd kbd-xs">A</kbd> <kbd class="kbd kbd-xs">S</kbd> <kbd class="kbd kbd-xs">D</kbd>.
        Crates can only be pushed, never pulled. Get every one onto a ring.
      </p>
    </aside>
  </main>

  <footer class="flex flex-wrap items-center justify-between gap-2 border-t border-line py-5 font-mono text-[11px] text-ink-soft">
    <span>Built by a Builder agent and a Tester agent from one shared spec.</span>
    <span>three.js · Tailwind CSS · daisyUI</span>
  </footer>
</div>
`;

const moveCountEl = app.querySelector('[data-testid="move-count"]') as HTMLElement;
const pushCountEl = app.querySelector('[data-testid="push-count"]') as HTMLElement;
const toastSlot = app.querySelector('[data-role="toast"]') as HTMLElement;
const endMessage = app.querySelector('[data-testid="end-message"]') as HTMLElement;
const board = app.querySelector('[data-testid="board"]') as HTMLElement;
const restartButton = app.querySelector('[data-testid="restart-button"]') as HTMLButtonElement;
const undoButton = app.querySelector('[data-testid="undo-button"]') as HTMLButtonElement;
const previousButton = app.querySelector('[data-testid="previous-button"]') as HTMLButtonElement;
const nextButton = app.querySelector('[data-testid="next-button"]') as HTMLButtonElement;

board.style.gridTemplateColumns = `repeat(${state.width}, var(--cell))`;

const stage = createStage(app.querySelector('[data-role="stage"]') as HTMLElement, state);
if (!stage) (app.querySelector('[data-role="stage-fallback"]') as HTMLElement).hidden = false;

const cells: HTMLElement[][] = [];
const inside = reachableCells(state);
const wallKeys = new Set(state.walls.map((w) => `${w.row},${w.col}`));
for (let r = 0; r < state.height; r++) {
  const rowCells: HTMLElement[] = [];
  for (let c = 0; c < state.width; c++) {
    const cell = document.createElement('div');
    cell.setAttribute('data-testid', `cell-${r}-${c}`);
    cell.className = inside.has(`${r},${c}`) || wallKeys.has(`${r},${c}`) ? 'cell' : 'cell cell-void';
    board.appendChild(cell);
    rowCells.push(cell);
  }
  cells.push(rowCells);
}

function render(): void {
  moveCountEl.textContent = String(state.moves);
  pushCountEl.textContent = String(state.pushes);

  const won = isWon(state);
  let winMessage = toastSlot.querySelector('[data-testid="win-message"]') as HTMLElement | null;
  if (won && !winMessage) {
    winMessage = document.createElement('div');
    winMessage.setAttribute('data-testid', 'win-message');
    winMessage.className =
      'toast-in pointer-events-auto flex w-full max-w-md items-center gap-4 rounded-[20px] bg-ink p-3 pr-4 text-paper shadow-[0_24px_48px_-24px_rgb(28_27_24/0.7)]';
    winMessage.innerHTML = `
      <span class="grid size-11 shrink-0 place-items-center rounded-[14px] bg-clay">
        <svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5 10 17 19 7"/></svg>
      </span>
      <div class="min-w-0 flex-1">
        <p class="font-display text-xl leading-tight">Solved<span class="text-clay">.</span></p>
        <p class="font-mono text-[11px] text-paper/60">${state.moves} moves · ${state.pushes} pushes</p>
      </div>
      ${isLastLevel ? '' : `<button type="button" data-action="next" class="btn btn-primary btn-sm rounded-full shadow-none">Next ${arrow(90)}</button>`}`;
    winMessage.querySelector('[data-action="next"]')?.addEventListener('click', () => loadLevel(levelIndex + 1));
    toastSlot.append(winMessage);
  } else if (!won && winMessage) {
    winMessage.remove();
  }

  endMessage.hidden = !(won && isLastLevel);
  previousButton.disabled = levelIndex === 0;
  nextButton.disabled = !won || isLastLevel;
  nextButton.innerHTML = isLastLevel ? 'Final level' : `Next level ${arrow(90)}`;
  stage?.update(state, facing, won);

  const wallSet = new Set(state.walls.map((w) => `${w.row},${w.col}`));
  const goalSet = new Set(state.goals.map((g) => `${g.row},${g.col}`));
  const boxSet = new Set(state.boxes.map((b) => `${b.row},${b.col}`));
  const playerKey = `${state.player.row},${state.player.col}`;

  for (let r = 0; r < state.height; r++) {
    for (let c = 0; c < state.width; c++) {
      const key = `${r},${c}`;
      let kind: string;
      if (wallSet.has(key)) kind = 'wall';
      else if (playerKey === key) kind = goalSet.has(key) ? 'player-on-goal' : 'player';
      else if (boxSet.has(key)) kind = goalSet.has(key) ? 'box-on-goal' : 'box';
      else if (goalSet.has(key)) kind = 'goal';
      else kind = 'floor';
      cells[r][c].setAttribute('data-kind', kind);

      if (kind === 'player' || kind === 'player-on-goal') {
        const walkingClass = movingDirection ? ' is-walking' : '';
        const facingClass = movingDirection ? ` facing-${movingDirection}` : '';
        cells[r][c].innerHTML = `
          <span class="person-avatar${walkingClass}${facingClass}" aria-label="Player">
            <span class="avatar-shadow"></span>
            <span class="avatar-head"><span class="avatar-eye"></span></span>
            <span class="avatar-body"></span>
            <span class="avatar-arm avatar-arm-left"></span>
            <span class="avatar-arm avatar-arm-right"></span>
            <span class="avatar-leg avatar-leg-left"></span>
            <span class="avatar-leg avatar-leg-right"></span>
          </span>`;
      } else {
        cells[r][c].replaceChildren();
      }
    }
  }
}

function loadLevel(index: number): void {
  if (index < 0 || index >= LEVELS.length) return;
  const url = new URL(window.location.href);
  url.searchParams.set('level', String(index + 1));
  window.location.assign(url.toString());
}

function move(direction: Direction): void {
  if (isWon(state)) return;
  const previousState = state;
  state = step(state, direction);

  facing = direction;
  if (state !== previousState) {
    movingDirection = direction;
    if (movementAnimationTimer !== undefined) window.clearTimeout(movementAnimationTimer);
    movementAnimationTimer = window.setTimeout(() => {
      movingDirection = null;
      render();
    }, 280);
  }
  render();
}

restartButton.addEventListener('click', () => {
  state = reset(state);
  render();
});

undoButton.addEventListener('click', () => {
  state = undo(state);
  render();
});

previousButton.addEventListener('click', () => loadLevel(levelIndex - 1));
nextButton.addEventListener('click', () => {
  if (isWon(state) && levelIndex < LEVELS.length - 1) loadLevel(levelIndex + 1);
});

for (const button of app.querySelectorAll<HTMLButtonElement>('[data-direction]')) {
  button.addEventListener('click', () => move(button.dataset.direction as Direction));
}

document.addEventListener('keydown', (event: KeyboardEvent) => {
  const key = event.key;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) event.preventDefault();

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
  if (isWon(state)) return;

  let direction: Direction | null = null;
  if (key === 'ArrowUp' || lower === 'w') direction = 'up';
  else if (key === 'ArrowDown' || lower === 's') direction = 'down';
  else if (key === 'ArrowLeft' || lower === 'a') direction = 'left';
  else if (key === 'ArrowRight' || lower === 'd') direction = 'right';

  if (direction) move(direction);
});

render();
