import { CHAPTERS, levelHref, type Chapter } from './chapters';
import { parseLevel } from './index';
import { parseTerrain } from './mechanics';
import { loadBest } from './progress';
import { reachableCells } from './stage';

const REPO_URL = 'https://github.com/Suryanshu1005/agentbench-sokoban';

const NAV = [
  { id: 'play', label: 'Play' },
  { id: 'how-to-play', label: 'How to play' },
  { id: 'levels', label: 'Levels' },
  { id: 'about', label: 'About' },
  { id: 'faq', label: 'FAQ' },
];

const KIND: Record<string, string> = {
  '#': 'wall',
  ' ': 'floor',
  '@': 'player',
  '+': 'player-on-goal',
  $: 'box',
  '*': 'box-on-goal',
  '.': 'goal',
};

const pad = (n: number) => String(n).padStart(2, '0');
const eyebrow = (text: string) => `<p class="font-mono text-[11px] uppercase tracking-[0.22em] text-clay">${text}</p>`;
const heading = (text: string) => `<h2 class="mt-4 font-display text-4xl leading-[1.02] tracking-tight sm:text-5xl">${text}</h2>`;

const logo = `
  <span class="grid size-9 place-items-center rounded-[10px] bg-ink text-paper">
    <svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 20 20 4"/></svg>
  </span>`;

const githubIcon = `<svg viewBox="0 0 24 24" class="size-4" fill="currentColor" aria-hidden="true"><path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.11.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.68.8.56A11.5 11.5 0 0 0 12 .5Z"/></svg>`;

function miniBoard(xsb: string, size: number, inside?: Set<string>, ice?: ReadonlySet<string>): string {
  const rows = xsb.split('\n');
  const width = Math.max(...rows.map((row) => row.length));
  const cells = rows
    .flatMap((row, r) =>
      Array.from({ length: width }, (_, c) => {
        const ch = row[c] ?? ' ';
        const kind = inside && ch === ' ' && !inside.has(`${r},${c}`) ? 'void' : (KIND[ch] ?? 'floor');
        return `<span class="mini${ice?.has(`${r},${c}`) ? ' is-ice' : ''}" data-kind="${kind}"></span>`;
      }),
    )
    .join('');
  return `<div class="mini-board" style="--mini:${size}px;grid-template-columns:repeat(${width},var(--mini))" aria-hidden="true">${cells}</div>`;
}

function difficulty(moves: number): { label: string; tone: string } {
  if (moves <= 10) return { label: 'Tutorial', tone: 'bg-base-200 text-ink-soft' };
  if (moves <= 30) return { label: 'Easy', tone: 'bg-sage/15 text-sage' };
  if (moves <= 70) return { label: 'Medium', tone: 'bg-crate/25 text-[#8a5a24]' };
  if (moves <= 95) return { label: 'Hard', tone: 'bg-clay/15 text-clay' };
  return { label: 'Expert', tone: 'bg-ink text-paper' };
}

export function siteHeader(): string {
  const links = NAV.map(
    (n) => `<a href="#${n.id}" data-nav="${n.id}" class="shrink-0 rounded-full px-3 py-1.5 text-sm text-ink-soft transition-colors hover:text-ink data-active:bg-base-200 data-active:text-ink">${n.label}</a>`,
  ).join('');

  return `
  <header data-role="site-header" class="sticky top-0 z-40 -mx-5 border-b border-transparent bg-paper/85 px-5 backdrop-blur-md transition-colors data-scrolled:border-line sm:-mx-8 sm:px-8">
    <div class="flex h-16 items-center justify-between gap-4">
      <a href="#play" class="flex shrink-0 items-center gap-3">
        ${logo}
        <span class="font-display text-[26px] leading-none tracking-tight">Sokoban</span>
      </a>
      <nav aria-label="Primary" class="-mr-2 flex min-w-0 items-center gap-0.5 overflow-x-auto">${links}</nav>
      <a href="${REPO_URL}" target="_blank" rel="noopener noreferrer" class="btn btn-sm hidden shrink-0 rounded-full border-line bg-surface font-medium shadow-none hover:border-ink md:inline-flex">${githubIcon} GitHub</a>
    </div>
  </header>`;
}

export function levelStrip(chapter: Chapter, levelIndex: number): string {
  const tabs = CHAPTERS.map((c) => {
    const active = c.id === chapter.id;
    const tone = active ? 'bg-ink text-paper' : 'text-ink-soft hover:bg-base-200 hover:text-ink';
    return `<a href="${levelHref(c, 0)}" data-testid="chapter-${c.id}" ${active ? 'aria-current="page"' : ''}
      class="rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${tone}">${c.title}</a>`;
  }).join('');
  const chips = chapter.levels.map((level, i) => {
    const current = i === levelIndex;
    const tone = current ? 'bg-ink text-paper' : 'text-ink-soft hover:bg-base-200 hover:text-ink';
    return `<a href="${levelHref(chapter, i)}" title="${level.name}" ${current ? 'aria-current="page"' : ''}
      class="grid h-8 min-w-8 place-items-center rounded-full px-2 font-mono text-xs transition-colors ${tone}">${pad(i + 1)}</a>`;
  }).join('');

  return `
  <div class="mb-5 flex flex-wrap items-center justify-between gap-3">
    <div class="flex flex-wrap items-center gap-3">
      <nav aria-label="Chapters" class="flex items-center gap-1 rounded-full border border-line bg-surface/80 p-1">${tabs}</nav>
      <nav aria-label="Levels" class="flex items-center gap-1 rounded-full border border-line bg-surface/80 p-1">${chips}</nav>
    </div>
    <a href="#how-to-play" class="text-sm text-ink-soft underline-offset-4 transition-colors hover:text-ink hover:underline">New here? Learn the rules &rarr;</a>
  </div>`;
}

function howToPlay(): string {
  const rules = [
    { xsb: '#######\n#  @  #\n#######', title: 'Walk the floor', text: 'Move one square at a time with the arrow keys, WASD or the on-screen pad. Walls stop you.' },
    { xsb: '#######\n# @$ .#\n#######', title: 'Push, never pull', text: 'Walk into a crate to push it one square, as long as the space behind it is free.' },
    { xsb: '#######\n#@$$..#\n#######', title: 'One crate at a time', text: 'Two crates in a row are too heavy. Neither will budge until you approach from another side.' },
    { xsb: '#######\n#  @* #\n#######', title: 'Fill every ring', text: 'A crate on a ring turns green. Store every crate and the warehouse is solved.' },
  ];
  const tips = [
    { title: 'Corners are traps', text: 'A crate pushed into a corner can never leave. Unless that corner holds a ring, undo right away.' },
    { title: 'Walls are rails', text: 'A crate against a wall can only slide along it. Make sure there is a ring on that line first.' },
    { title: 'Plan the last crate first', text: 'Deep rings block the way to others. Fill the hardest-to-reach ring before the easy ones.' },
    { title: 'Undo is free', text: 'There is no penalty for experimenting. Press U as often as you like, or R to start over.' },
  ];
  const keys = [
    ['Move', '<kbd class="kbd kbd-sm">&uarr;</kbd><kbd class="kbd kbd-sm">&darr;</kbd><kbd class="kbd kbd-sm">&larr;</kbd><kbd class="kbd kbd-sm">&rarr;</kbd> or <kbd class="kbd kbd-sm">W</kbd><kbd class="kbd kbd-sm">A</kbd><kbd class="kbd kbd-sm">S</kbd><kbd class="kbd kbd-sm">D</kbd>'],
    ['Undo', '<kbd class="kbd kbd-sm">U</kbd>'],
    ['Restart', '<kbd class="kbd kbd-sm">R</kbd>'],
  ];

  return `
  <section id="how-to-play" class="scroll-mt-20 border-t border-line py-20">
    <div class="grid gap-12 lg:grid-cols-[340px_minmax(0,1fr)]">
      <div>
        ${eyebrow('01 &mdash; How to play')}
        ${heading('Push, don&rsquo;t pull.')}
        <p class="mt-5 leading-relaxed text-ink-soft">Sokoban (<span lang="ja">倉庫番</span>, &ldquo;warehouse keeper&rdquo;) is a pure logic puzzle. You are the keeper, and the crates only move when you push them. Every level can be solved, but one careless push can trap a crate for good.</p>
        <dl class="mt-8 divide-y divide-line rounded-2xl border border-line bg-surface">
          ${keys.map(([label, value]) => `<div class="flex items-center justify-between gap-4 px-4 py-3"><dt class="text-sm text-ink-soft">${label}</dt><dd class="flex flex-wrap items-center justify-end gap-1 text-xs text-ink-soft">${value}</dd></div>`).join('')}
        </dl>
      </div>
      <ol class="grid gap-4 sm:grid-cols-2">
        ${rules.map((rule, i) => `
        <li class="flex flex-col rounded-[22px] border border-line bg-surface p-5">
          <div class="grid h-28 place-items-center rounded-2xl bg-paper">${miniBoard(rule.xsb, 22)}</div>
          <p class="mt-5 font-mono text-[11px] text-ink-soft">${pad(i + 1)}</p>
          <h3 class="mt-1 font-display text-2xl tracking-tight">${rule.title}</h3>
          <p class="mt-2 text-sm leading-relaxed text-ink-soft">${rule.text}</p>
        </li>`).join('')}
      </ol>
    </div>

    <div class="mt-16">
      <h3 class="font-mono text-[11px] uppercase tracking-[0.22em] text-ink-soft">Strategy notes</h3>
      <ul class="mt-5 grid gap-px overflow-hidden rounded-[22px] border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
        ${tips.map((tip) => `
        <li class="bg-surface p-5">
          <h4 class="font-display text-xl tracking-tight">${tip.title}</h4>
          <p class="mt-2 text-sm leading-relaxed text-ink-soft">${tip.text}</p>
        </li>`).join('')}
      </ul>
    </div>
  </section>`;
}

function levelCards(chapter: Chapter, playing: Chapter, levelIndex: number): string {
  return chapter.levels.map((level, i) => {
    const state = parseLevel(level.xsb);
    const moves = level.solution.length;
    const pushes = [...level.solution].filter((ch) => ch !== ch.toLowerCase()).length;
    const { label, tone } = difficulty(moves);
    const current = chapter.id === playing.id && i === levelIndex;
    const best = loadBest(level);
    const stars = [1, 2, 3].map((n) => `<span class="${best && n <= best.stars ? 'text-clay' : 'text-line'}">&#9733;</span>`).join('');
    return `
    <li>
      <a href="${levelHref(chapter, i)}" ${current ? 'aria-current="page"' : ''} class="group flex h-full flex-col rounded-[22px] border bg-surface p-4 transition hover:-translate-y-0.5 hover:border-ink ${current ? 'border-ink' : 'border-line'}">
        <div class="relative grid h-40 place-items-center rounded-2xl bg-paper">
          ${miniBoard(level.xsb, 13, reachableCells(state), parseTerrain(level.ice).ice)}
          ${current ? '<span class="absolute left-3 top-3 rounded-full bg-ink px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.15em] text-paper">Playing</span>' : ''}
        </div>
        <div class="mt-4 flex items-center justify-between">
          <span class="font-mono text-xs text-ink-soft">${pad(i + 1)}</span>
          <span class="rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] ${tone}">${label}</span>
        </div>
        <h3 class="mt-1 font-display text-2xl capitalize tracking-tight">${level.name.replace(/-/g, ' ')}</h3>
        <p class="mt-1 flex items-center gap-2 text-xs text-ink-soft"><span class="tracking-widest" aria-label="${best ? `${best.stars} of 3 stars` : 'Not solved yet'}">${stars}</span>${best ? `best ${best.moves}` : 'not solved yet'}</p>
        ${level.lesson ? `<p class="mt-2 text-xs leading-relaxed text-ink-soft">${level.lesson}</p>` : ''}
        <p class="mt-auto pt-3 font-mono text-[11px] leading-relaxed text-ink-soft">${state.boxes.length} crates &middot; ${state.width}&times;${state.height} &middot; par ${moves} moves / ${pushes} pushes</p>
      </a>
    </li>`;
  }).join('');
}

function levelsSection(playing: Chapter, levelIndex: number): string {
  const total = CHAPTERS.reduce((n, c) => n + c.levels.length, 0);
  const groups = CHAPTERS.map((chapter) => `
    <div class="mt-12">
      <div class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h3 class="font-display text-3xl tracking-tight">${chapter.title}</h3>
        <p class="text-sm text-ink-soft">${chapter.blurb}</p>
      </div>
      <ul class="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">${levelCards(chapter, playing, levelIndex)}</ul>
    </div>`).join('');

  return `
  <section id="levels" class="scroll-mt-20 border-t border-line py-20">
    <div class="flex flex-wrap items-end justify-between gap-6">
      <div class="max-w-xl">
        ${eyebrow('02 &mdash; Levels')}
        ${heading(`${total} levels, ${CHAPTERS.length} rule sets.`)}
        <p class="mt-5 leading-relaxed text-ink-soft">Start with a single crate and work up to cramped rooms where every push matters, then learn new mechanics one chapter at a time. Each level ships with a reference solution, replayed move by move to prove it can be won.</p>
      </div>
      <a href="?level=1" class="btn rounded-full border-line bg-surface font-medium shadow-none hover:border-ink">Start from level 1</a>
    </div>
    ${groups}
  </section>`;
}

function aboutSection(): string {
  const steps = [
    { title: 'One shared spec', text: 'A single document defines the rules, the level format, the public API and 28 acceptance criteria.' },
    { title: 'Build and test in parallel', text: 'A Builder agent writes the game while a Tester agent writes black-box tests. Each is sandboxed to its own folder.' },
    { title: 'Run and report', text: 'An orchestrator type-checks, runs Vitest and Playwright, and hands the Builder a precise failure report.' },
    { title: 'Dispute and converge', text: 'If a test goes beyond the spec, the Builder disputes it and the Tester fixes or upholds it. Rounds repeat until every criterion passes.' },
  ];
  const stats = [
    ['28', 'acceptance criteria'],
    ['2', 'sandboxed agents'],
    [String(CHAPTERS.reduce((n, c) => n + c.levels.length, 0)), 'verified levels'],
  ];

  return `
  <section id="about" class="scroll-mt-20 border-t border-line py-20">
    <div class="grid gap-12 lg:grid-cols-2">
      <div>
        ${eyebrow('03 &mdash; How it was built')}
        ${heading('Two agents, one spec.')}
        <p class="mt-5 max-w-lg leading-relaxed text-ink-soft">The game logic was implemented by an AI Builder and verified by an independent AI Tester. Both worked from the same specification, and neither could edit the other&rsquo;s files. The Tester never saw the implementation.</p>
        <dl class="mt-10 grid max-w-lg grid-cols-3 gap-6 border-t border-line pt-6">
          ${stats.map(([value, label]) => `<div><dd class="font-display text-4xl tracking-tight">${value}</dd><dt class="mt-1 text-xs leading-snug text-ink-soft">${label}</dt></div>`).join('')}
        </dl>
        <a href="${REPO_URL}" target="_blank" rel="noopener noreferrer" class="btn mt-10 rounded-full bg-ink font-medium text-paper shadow-none hover:bg-ink/90">${githubIcon} View the source</a>
      </div>
      <ol class="relative space-y-8 border-l border-line pl-8">
        ${steps.map((s, i) => `
        <li class="relative">
          <span class="absolute -left-[45px] grid size-[26px] place-items-center rounded-full border border-line bg-surface font-mono text-[10px] text-ink-soft">${pad(i + 1)}</span>
          <h3 class="font-display text-2xl tracking-tight">${s.title}</h3>
          <p class="mt-2 max-w-md text-sm leading-relaxed text-ink-soft">${s.text}</p>
        </li>`).join('')}
      </ol>
    </div>
  </section>`;
}

function faqSection(): string {
  const faqs = [
    ['Where does Sokoban come from?', 'Hiroyuki Imabayashi created it in 1981, and Thinking Rabbit published it in Japan in 1982. The name means &ldquo;warehouse keeper&rdquo;.'],
    ['Is every level solvable?', 'Yes. Each level has a reference solution that is replayed one move at a time to confirm it ends with every crate stored.'],
    ['I pushed a crate into a corner. Now what?', 'That crate is stuck for good. Press U to undo as many moves as you need, or R to restart the level.'],
    ['Can I undo after solving a level?', 'Yes. Movement locks once every crate is stored, but U still steps back and R restarts.'],
    ['Does my progress save?', 'Your best run and stars for each level are saved in this browser. A level itself always starts fresh.'],
    ['What is the 3D view?', 'A live three.js render of the same game state. The floor plan beside it is the exact board, and the two always match.'],
  ];

  return `
  <section id="faq" class="scroll-mt-20 border-t border-line py-20">
    <div class="grid gap-12 lg:grid-cols-[340px_minmax(0,1fr)]">
      <div>
        ${eyebrow('04 &mdash; FAQ')}
        ${heading('Questions, answered.')}
      </div>
      <div class="join join-vertical w-full">
        ${faqs.map(([q, a]) => `
        <details class="collapse collapse-plus join-item border border-line bg-surface">
          <summary class="collapse-title font-medium">${q}</summary>
          <div class="collapse-content text-sm leading-relaxed text-ink-soft"><p>${a}</p></div>
        </details>`).join('')}
      </div>
    </div>
  </section>`;
}

export function contentSections(chapter: Chapter, levelIndex: number): string {
  return howToPlay() + levelsSection(chapter, levelIndex) + aboutSection() + faqSection();
}

export function siteFooter(): string {
  const link = 'text-ink-soft transition-colors hover:text-ink';
  return `
  <footer class="border-t border-line py-12">
    <div class="flex flex-col gap-10 sm:flex-row sm:justify-between">
      <div class="max-w-xs">
        <a href="#play" class="flex items-center gap-3">${logo}<span class="font-display text-2xl tracking-tight">Sokoban</span></a>
        <p class="mt-4 text-sm leading-relaxed text-ink-soft">A classic warehouse puzzle, rebuilt by two AI agents from one shared spec.</p>
      </div>
      <nav aria-label="Footer" class="grid grid-cols-2 gap-x-16 gap-y-2 text-sm">
        <p class="mb-1 font-mono text-[11px] uppercase tracking-[0.2em]">Game</p>
        <p class="mb-1 font-mono text-[11px] uppercase tracking-[0.2em]">Project</p>
        <a href="#play" class="${link}">Play</a>
        <a href="#about" class="${link}">How it was built</a>
        <a href="#how-to-play" class="${link}">How to play</a>
        <a href="#faq" class="${link}">FAQ</a>
        <a href="#levels" class="${link}">Levels</a>
        <a href="${REPO_URL}" target="_blank" rel="noopener noreferrer" class="${link}">GitHub</a>
      </nav>
    </div>
    <div class="mt-12 flex flex-wrap justify-between gap-2 font-mono text-[11px] text-ink-soft">
      <span>AgentBench &middot; ${new Date().getFullYear()}</span>
      <span>three.js &middot; Tailwind CSS &middot; daisyUI</span>
    </div>
  </footer>`;
}

export function initNavigation(root: HTMLElement): void {
  const links = new Map([...root.querySelectorAll<HTMLAnchorElement>('[data-nav]')].map((a) => [a.dataset.nav!, a]));
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        for (const [id, link] of links) link.toggleAttribute('data-active', id === entry.target.id);
      }
    },
    { rootMargin: '-40% 0px -55% 0px' },
  );
  for (const id of links.keys()) {
    const section = root.querySelector(`#${id}`);
    if (section) observer.observe(section);
  }

  const header = root.querySelector('[data-role="site-header"]') as HTMLElement;
  const onScroll = () => header.toggleAttribute('data-scrolled', window.scrollY > 8);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}
