import '@fontsource-variable/fraunces/full.css';
import '@fontsource-variable/fraunces/full-italic.css';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './style.css';
import type { Direction, GameState, Position } from '../contract/types';
import { isWon, parseLevel, reset, undo } from './index';
import { LETTER_DIRECTION, hint, moveLetters, playerPath, starsFor, stuckBoxes, type Hint, type Stars } from './assist';
import { levelHref, selectFromSearch } from './chapters';
import { contentSections, initNavigation, levelStrip, siteFooter, siteHeader } from './content';
import { makeStep, parseTerrain } from './mechanics';
import { loadBest, recordRun, type BestRun } from './progress';
import { createStage, reachableCells } from './stage';

const arrow = (deg: number) =>
  `<svg viewBox="0 0 24 24" class="size-4" style="rotate:${deg}deg" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>`;

const app = document.getElementById('app');
if (!app) throw new Error('#app element not found');

const { chapter, levelIndex } = selectFromSearch(window.location.search);
const levels = chapter.levels;
const levelDef = levels[levelIndex];
const terrain = parseTerrain(levelDef.ice);
const step = makeStep(terrain);
let state: GameState = parseLevel(levelDef.xsb);
const isLastLevel = levelIndex === levels.length - 1;
let movingDirection: Direction | null = null;
let facing: Direction | null = null;
let movementAnimationTimer: number | undefined;

const initialState = state;
const par = levelDef.solution.length;
let best: BestRun | null = loadBest(levelDef);
let lastResult: { stars: Stars; improved: boolean } | null = null;
let activeHint: Hint | null = null;
let statusHtml = '';
let replay: { saved: GameState; index: number; paused: boolean; timer?: number } | null = null;
let ghostEnabled = false;
let ghostPath: Position[] = [];
let ghostIndex = 0;
let ghostTimer: number | undefined;

const pad = (n: number) => String(n).padStart(2, '0');

const padButton =
  'btn btn-square border-line bg-base-200 text-ink shadow-none hover:border-ink hover:bg-surface data-hinted:border-clay data-hinted:bg-clay-soft data-hinted:text-clay';
const sideButton = 'btn justify-between rounded-xl border-line bg-surface font-medium shadow-none hover:border-ink';
const assistButton = 'btn btn-sm justify-center rounded-xl border-line bg-surface font-medium shadow-none hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-paper';

app.innerHTML = `
<div class="mx-auto flex min-h-screen max-w-[1240px] flex-col px-5 sm:px-8">
  ${siteHeader()}

  <main class="flex-1">
  <section id="play" aria-label="Play" class="scroll-mt-20 pb-16 pt-6">
  ${levelStrip(chapter, levelIndex)}
  <div class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_372px]">
    <section aria-label="3D view" class="relative min-h-[460px] overflow-hidden rounded-[28px] border border-line bg-surface lg:min-h-[600px]">
      <div data-role="stage" class="absolute inset-0"></div>
      <p data-role="stage-fallback" hidden class="absolute inset-0 grid place-items-center p-8 text-center text-sm text-ink-soft">3D view is unavailable in this browser. The floor plan is fully playable.</p>

      <div class="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-6 p-6 sm:p-8">
        <div>
          <p class="font-mono text-[11px] uppercase tracking-[0.22em] text-ink-soft">${chapter.id === 'classic' ? 'Warehouse' : chapter.title} ${pad(levelIndex + 1)} / ${pad(levels.length)}</p>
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
          <div>
            <dt class="font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft">Par</dt>
            <dd data-role="par" class="mt-1 font-mono text-3xl tabular-nums text-ink-soft">${par}</dd>
          </div>
        </dl>
      </div>

      <div data-testid="end-message" hidden class="absolute inset-0 z-10 grid place-items-center bg-paper/75 p-6 backdrop-blur-[3px]">
        <div class="max-w-md text-center">
          <p class="font-mono text-[11px] uppercase tracking-[0.25em] text-clay">${chapter.id === 'classic' ? 'Campaign' : `${chapter.title} chapter`} complete</p>
          <h2 class="mt-4 font-display text-7xl leading-none tracking-tight sm:text-8xl">The End</h2>
          <p class="mx-auto mt-4 max-w-xs text-ink-soft">Every crate is home. You cleared all ${levels.length} ${chapter.id === 'classic' ? 'warehouses' : 'levels in this chapter'}.</p>
          <a href="${levelHref(chapter, 0)}" class="btn btn-outline mt-7 rounded-full px-6">Play again from level 1</a>
        </div>
      </div>

      <div data-role="toast" class="pointer-events-none absolute inset-x-4 bottom-4 z-20 flex justify-center sm:inset-x-6 sm:bottom-6"></div>
    </section>

    <aside class="flex flex-col gap-5">
      ${levelDef.lesson ? `
      <section aria-label="Lesson" class="rounded-[24px] border border-clay/30 bg-clay-soft/50 p-5">
        <h2 class="font-mono text-[11px] uppercase tracking-[0.22em] text-clay">${chapter.title} lesson</h2>
        <p data-testid="lesson" class="mt-2 text-sm leading-relaxed text-ink">${levelDef.lesson}</p>
      </section>` : ''}
      <section aria-label="Floor plan" class="rounded-[24px] border border-line bg-surface p-5">
        <div class="mb-4 flex items-center justify-between gap-3">
          <h2 class="font-mono text-[11px] uppercase tracking-[0.22em] text-ink-soft">Floor plan</h2>
          <ul class="flex items-center gap-3 text-[11px] text-ink-soft">
            <li class="flex items-center gap-1.5"><span class="size-2.5 rounded-[3px] bg-crate"></span>Crate</li>
            <li class="flex items-center gap-1.5"><span class="size-2.5 rounded-full border-2 border-clay"></span>Goal</li>
            <li class="flex items-center gap-1.5"><span class="size-2.5 rounded-[3px] bg-sage"></span>Stored</li>
            ${terrain.ice.size ? '<li class="flex items-center gap-1.5"><span class="size-2.5 rounded-[3px] bg-ice"></span>Ice</li>' : ''}
          </ul>
        </div>
        <div class="grid place-items-center overflow-x-auto"><div data-testid="board" class="board"></div></div>
        <div data-role="stuck-warning" role="alert" hidden class="mt-4 flex items-center justify-between gap-3 rounded-xl border border-error/30 bg-error/10 px-3 py-2 text-sm text-error">
          <span>A crate is stuck in a corner.</span>
          <button type="button" data-action="undo" class="btn btn-xs rounded-full border-error/40 bg-surface text-error shadow-none">Undo <kbd class="kbd kbd-xs">U</kbd></button>
        </div>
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

      <section aria-label="Assist" class="rounded-[24px] border border-line bg-surface p-5">
        <div class="flex items-center justify-between gap-3">
          <h2 class="font-mono text-[11px] uppercase tracking-[0.22em] text-ink-soft">Assist</h2>
          <span data-testid="best-run" class="font-mono text-[11px] text-ink-soft"></span>
        </div>
        <div class="mt-4 grid grid-cols-3 gap-2">
          <button type="button" data-testid="hint-button" class="${assistButton}">Hint <kbd class="kbd kbd-xs">H</kbd></button>
          <button type="button" data-testid="watch-button" class="${assistButton}">Watch</button>
          <button type="button" data-testid="ghost-button" aria-pressed="false" class="${assistButton}" title="Race a ghost of your best run">Ghost</button>
        </div>
        <p data-testid="assist-status" aria-live="polite" class="mt-3 text-sm leading-relaxed text-ink-soft empty:hidden"></p>
        <div data-role="replay-bar" hidden class="mt-3">
          <progress data-role="replay-progress" class="progress progress-primary w-full" value="0" max="${par}"></progress>
          <div class="mt-2 flex items-center justify-between gap-2">
            <span data-role="replay-count" class="font-mono text-[11px] text-ink-soft"></span>
            <div class="flex gap-2">
              <button type="button" data-testid="replay-pause" class="btn btn-xs rounded-full border-line bg-surface shadow-none">Pause</button>
              <button type="button" data-testid="replay-stop" class="btn btn-xs rounded-full border-line bg-surface shadow-none">Stop <kbd class="kbd kbd-xs">Esc</kbd></button>
            </div>
          </div>
        </div>
      </section>

      <p class="px-1 text-xs leading-relaxed text-ink-soft">
        Walk with the arrow keys or <kbd class="kbd kbd-xs">W</kbd> <kbd class="kbd kbd-xs">A</kbd> <kbd class="kbd kbd-xs">S</kbd> <kbd class="kbd kbd-xs">D</kbd>.
        Crates can only be pushed, never pulled. Get every one onto a ring.
      </p>
    </aside>
  </div>
  </section>

  ${contentSections(chapter, levelIndex)}
  </main>

  ${siteFooter()}
</div>
`;

initNavigation(app);

const moveCountEl = app.querySelector('[data-testid="move-count"]') as HTMLElement;
const pushCountEl = app.querySelector('[data-testid="push-count"]') as HTMLElement;
const toastSlot = app.querySelector('[data-role="toast"]') as HTMLElement;
const endMessage = app.querySelector('[data-testid="end-message"]') as HTMLElement;
const board = app.querySelector('[data-testid="board"]') as HTMLElement;
const restartButton = app.querySelector('[data-testid="restart-button"]') as HTMLButtonElement;
const undoButton = app.querySelector('[data-testid="undo-button"]') as HTMLButtonElement;
const previousButton = app.querySelector('[data-testid="previous-button"]') as HTMLButtonElement;
const nextButton = app.querySelector('[data-testid="next-button"]') as HTMLButtonElement;
const stuckWarning = app.querySelector('[data-role="stuck-warning"]') as HTMLElement;
const bestEl = app.querySelector('[data-testid="best-run"]') as HTMLElement;
const hintButton = app.querySelector('[data-testid="hint-button"]') as HTMLButtonElement;
const watchButton = app.querySelector('[data-testid="watch-button"]') as HTMLButtonElement;
const ghostButton = app.querySelector('[data-testid="ghost-button"]') as HTMLButtonElement;
const statusEl = app.querySelector('[data-testid="assist-status"]') as HTMLElement;
const replayBar = app.querySelector('[data-role="replay-bar"]') as HTMLElement;
const replayProgress = app.querySelector('[data-role="replay-progress"]') as HTMLProgressElement;
const replayCount = app.querySelector('[data-role="replay-count"]') as HTMLElement;
const pauseButton = app.querySelector('[data-testid="replay-pause"]') as HTMLButtonElement;
const stopButton = app.querySelector('[data-testid="replay-stop"]') as HTMLButtonElement;
const padButtons = [...app.querySelectorAll<HTMLButtonElement>('[data-direction]')];

board.style.gridTemplateColumns = `repeat(${state.width}, var(--cell))`;
// Keep wide levels inside the sidebar card (about 300px of usable width).
board.style.setProperty('--cell', `${Math.min(34, Math.floor((300 - (state.width - 1) * 3) / state.width))}px`);

const stage = createStage(app.querySelector('[data-role="stage"]') as HTMLElement, state, terrain.ice);
if (!stage) (app.querySelector('[data-role="stage-fallback"]') as HTMLElement).hidden = false;

const cells: HTMLElement[][] = [];
const cellHtml: string[][] = [];
const inside = reachableCells(state);
const wallKeys = new Set(state.walls.map((w) => `${w.row},${w.col}`));
for (let r = 0; r < state.height; r++) {
  const rowCells: HTMLElement[] = [];
  for (let c = 0; c < state.width; c++) {
    const cell = document.createElement('div');
    cell.setAttribute('data-testid', `cell-${r}-${c}`);
    cell.className = inside.has(`${r},${c}`) || wallKeys.has(`${r},${c}`) ? 'cell' : 'cell cell-void';
    if (terrain.ice.has(`${r},${c}`)) cell.classList.add('is-ice');
    board.appendChild(cell);
    rowCells.push(cell);
  }
  cells.push(rowCells);
  cellHtml.push(rowCells.map(() => ''));
}

const DELTA: Record<Direction, [number, number]> = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };
const posKey = (p: Position) => `${p.row},${p.col}`;

function starsHtml(count: number, dim: string): string {
  return [1, 2, 3].map((i) => `<span class="${i <= count ? 'text-clay' : dim}">&#9733;</span>`).join('');
}

function avatarHtml(): string {
  const walkingClass = movingDirection ? ' is-walking' : '';
  const facingClass = movingDirection ? ` facing-${movingDirection}` : '';
  return `
    <span class="person-avatar${walkingClass}${facingClass}" aria-label="Player">
      <span class="avatar-shadow"></span>
      <span class="avatar-head"><span class="avatar-eye"></span></span>
      <span class="avatar-body"></span>
      <span class="avatar-arm avatar-arm-left"></span>
      <span class="avatar-arm avatar-arm-right"></span>
      <span class="avatar-leg avatar-leg-left"></span>
      <span class="avatar-leg avatar-leg-right"></span>
    </span>`;
}

function hintHtml(h: Hint): string {
  if (h.kind === 'solved') return 'This warehouse is already solved.';
  if (h.kind === 'off-track') {
    return 'Your moves have left the reference path, so no hint is available. <button type="button" data-action="restart" class="link link-hover font-medium text-clay">Restart</button> to get hints again.';
  }
  return `Next: <strong class="font-medium text-ink">${h.push ? 'push' : 'walk'} ${h.direction}</strong> <span class="font-mono text-[11px]">(move ${h.index + 1} of ${par})</span>`;
}

function renderToast(won: boolean): void {
  let winMessage = toastSlot.querySelector('[data-testid="win-message"]') as HTMLElement | null;
  if (!won) {
    winMessage?.remove();
    return;
  }
  if (winMessage) return;

  const detail = replay
    ? 'Reference solution'
    : `<span class="text-sm tracking-widest">${starsHtml(lastResult?.stars ?? starsFor(state.moves, par), 'text-paper/25')}</span>${lastResult?.improved ? ' &middot; New best' : ''}`;
  winMessage = document.createElement('div');
  winMessage.setAttribute('data-testid', 'win-message');
  winMessage.className =
    'toast-in pointer-events-auto flex w-full max-w-md items-center gap-4 rounded-[20px] bg-ink p-3 pr-4 text-paper shadow-[0_24px_48px_-24px_rgb(28_27_24/0.7)]';
  winMessage.innerHTML = `
    <span class="grid size-11 shrink-0 place-items-center rounded-[14px] bg-clay">
      <svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5 10 17 19 7"/></svg>
    </span>
    <div class="min-w-0 flex-1">
      <p class="font-display text-xl leading-tight">Solved<span class="text-clay">.</span> <span data-testid="win-stars" class="font-sans text-xs text-paper/70">${detail}</span></p>
      <p class="font-mono text-[11px] text-paper/60">${state.moves} moves &middot; ${state.pushes} pushes &middot; par ${par}</p>
    </div>
    ${isLastLevel || replay ? '' : `<button type="button" data-action="next" class="btn btn-primary btn-sm rounded-full shadow-none">Next ${arrow(90)}</button>`}`;
  winMessage.querySelector('[data-action="next"]')?.addEventListener('click', () => loadLevel(levelIndex + 1));
  toastSlot.append(winMessage);
}

function renderAssist(): void {
  const watching = replay !== null;
  hintButton.disabled = watching;
  watchButton.disabled = watching;
  ghostButton.disabled = watching || !best;
  ghostButton.setAttribute('aria-pressed', String(ghostEnabled));
  bestEl.innerHTML = best ? `Best ${best.moves} &middot; ${starsHtml(best.stars, 'text-line')}` : 'No best run yet';
  statusEl.innerHTML = statusHtml;
  replayBar.hidden = !watching;
  if (replay) {
    const finished = replay.index >= par;
    replayProgress.value = replay.index;
    replayCount.textContent = `${replay.index} / ${par}`;
    pauseButton.textContent = finished ? 'Done' : replay.paused ? 'Resume' : 'Pause';
    pauseButton.disabled = finished;
  }
  undoButton.disabled = watching;
  restartButton.disabled = watching;
  for (const button of padButtons) {
    button.disabled = watching;
    button.toggleAttribute('data-hinted', activeHint?.kind === 'next' && button.dataset.direction === activeHint.direction);
  }
}

function render(): void {
  moveCountEl.textContent = String(state.moves);
  pushCountEl.textContent = String(state.pushes);

  const won = isWon(state);
  renderToast(won);
  endMessage.hidden = !(won && isLastLevel && !replay);
  previousButton.disabled = levelIndex === 0;
  nextButton.disabled = !won || isLastLevel || replay !== null;
  nextButton.innerHTML = isLastLevel ? 'Final level' : `Next level ${arrow(90)}`;

  const stuck = new Set(replay ? [] : stuckBoxes(state).map(posKey));
  stuckWarning.hidden = stuck.size === 0;
  const ghostPos = ghostEnabled && !replay ? ghostPath[ghostIndex] ?? null : null;
  const ghostKey = ghostPos ? posKey(ghostPos) : null;
  let hintKey: string | null = null;
  if (activeHint?.kind === 'next') {
    const [dr, dc] = DELTA[activeHint.direction];
    hintKey = `${state.player.row + dr},${state.player.col + dc}`;
  }
  stage?.update(state, facing, won, stuck);
  stage?.setGhost(ghostPos);
  renderAssist();

  const wallSet = new Set(state.walls.map(posKey));
  const goalSet = new Set(state.goals.map(posKey));
  const boxSet = new Set(state.boxes.map(posKey));
  const playerKey = posKey(state.player);

  for (let r = 0; r < state.height; r++) {
    for (let c = 0; c < state.width; c++) {
      const key = `${r},${c}`;
      let kind: string;
      if (wallSet.has(key)) kind = 'wall';
      else if (playerKey === key) kind = goalSet.has(key) ? 'player-on-goal' : 'player';
      else if (boxSet.has(key)) kind = goalSet.has(key) ? 'box-on-goal' : 'box';
      else if (goalSet.has(key)) kind = 'goal';
      else kind = 'floor';
      const cell = cells[r][c];
      cell.setAttribute('data-kind', kind);
      cell.classList.toggle('is-stuck', stuck.has(key));
      cell.classList.toggle('is-hint', key === hintKey);

      const html = key === playerKey ? avatarHtml() : key === ghostKey ? '<span class="ghost-marker"></span>' : '';
      if (cellHtml[r][c] !== html) {
        cell.innerHTML = html;
        cellHtml[r][c] = html;
      }
    }
  }
}

function loadLevel(index: number): void {
  if (index < 0 || index >= levels.length) return;
  const url = new URL(window.location.href);
  url.searchParams.set('level', String(index + 1));
  window.location.assign(url.toString());
}

function animateStep(direction: Direction): void {
  movingDirection = direction;
  if (movementAnimationTimer !== undefined) window.clearTimeout(movementAnimationTimer);
  movementAnimationTimer = window.setTimeout(() => {
    movingDirection = null;
    render();
  }, 280);
}

function commit(next: GameState): void {
  state = next;
  activeHint = null;
  statusHtml = '';
  render();
}

function resetGhost(): void {
  window.clearInterval(ghostTimer);
  ghostTimer = undefined;
  ghostIndex = 0;
  if (best) ghostPath = playerPath(initialState, best.letters, step);
}

function startGhost(): void {
  if (ghostTimer !== undefined) return;
  ghostTimer = window.setInterval(() => {
    if (ghostIndex >= ghostPath.length - 1) {
      window.clearInterval(ghostTimer);
      return;
    }
    ghostIndex++;
    render();
  }, 250);
}

function move(direction: Direction): void {
  if (replay || isWon(state)) return;
  const previous = state;
  const next = step(state, direction);
  facing = direction;
  if (next.moves !== previous.moves) {
    animateStep(direction);
    if (ghostEnabled && previous.moves === 0) startGhost();
  }
  if (isWon(next) && !isWon(previous)) {
    const result = recordRun(levelDef, moveLetters(next));
    best = result.best;
    lastResult = { stars: starsFor(next.moves, par), improved: result.improved };
  }
  commit(next);
}

function restart(): void {
  if (replay) return;
  resetGhost();
  commit(reset(state));
}

function undoMove(): void {
  if (replay) return;
  commit(undo(state));
}

function showHint(): void {
  if (replay) return;
  activeHint = hint(state, levelDef.solution);
  statusHtml = hintHtml(activeHint);
  render();
}

function toggleGhost(): void {
  if (!best || replay) return;
  ghostEnabled = !ghostEnabled;
  resetGhost();
  if (ghostEnabled && state.moves > 0) startGhost();
  render();
}

function replayTick(): void {
  if (!replay || replay.paused) return;
  const letter = levelDef.solution[replay.index];
  const direction = LETTER_DIRECTION[letter.toLowerCase()];
  facing = direction;
  animateStep(direction);
  state = step(state, direction);
  replay.index++;
  if (replay.index >= par) {
    window.clearInterval(replay.timer);
    statusHtml = 'Reference solution complete. Press Stop to return to your game.';
  }
  render();
}

function watchSolution(): void {
  if (replay) return;
  replay = { saved: state, index: 0, paused: false };
  window.clearInterval(ghostTimer);
  ghostTimer = undefined;
  activeHint = null;
  statusHtml = 'Watching the reference solution.';
  state = reset(state);
  toastSlot.replaceChildren();
  replay.timer = window.setInterval(replayTick, 300);
  render();
}

function togglePause(): void {
  if (!replay || replay.index >= par) return;
  replay.paused = !replay.paused;
  render();
}

function stopReplay(): void {
  if (!replay) return;
  window.clearInterval(replay.timer);
  state = replay.saved;
  replay = null;
  statusHtml = '';
  toastSlot.replaceChildren();
  resetGhost();
  render();
}

restartButton.addEventListener('click', restart);
undoButton.addEventListener('click', undoMove);
hintButton.addEventListener('click', showHint);
watchButton.addEventListener('click', watchSolution);
ghostButton.addEventListener('click', toggleGhost);
pauseButton.addEventListener('click', togglePause);
stopButton.addEventListener('click', stopReplay);
stuckWarning.addEventListener('click', (event) => {
  if ((event.target as HTMLElement).closest('[data-action="undo"]')) undoMove();
});
statusEl.addEventListener('click', (event) => {
  if ((event.target as HTMLElement).closest('[data-action="restart"]')) restart();
});

previousButton.addEventListener('click', () => loadLevel(levelIndex - 1));
nextButton.addEventListener('click', () => {
  if (isWon(state) && !replay && levelIndex < levels.length - 1) loadLevel(levelIndex + 1);
});

for (const button of padButtons) {
  button.addEventListener('click', () => move(button.dataset.direction as Direction));
}

document.addEventListener('keydown', (event: KeyboardEvent) => {
  const key = event.key;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) event.preventDefault();

  if (key === 'Escape') {
    stopReplay();
    return;
  }
  if (replay) return;

  const lower = key.toLowerCase();
  if (lower === 'u') {
    undoMove();
    return;
  }
  if (lower === 'r') {
    restart();
    return;
  }
  if (lower === 'h') {
    showHint();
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

resetGhost();
render();
