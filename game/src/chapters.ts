import { LEVELS } from '../contract/levels';
import type { LevelDef } from '../contract/types';

export interface MechanicLevel extends LevelDef {
  // Rows aligned with `xsb`; '~' marks ice.
  ice?: readonly string[];
  lesson?: string;
}

export interface Chapter {
  id: string;
  title: string;
  blurb: string;
  levels: readonly MechanicLevel[];
}

export const ICE_LEVELS: readonly MechanicLevel[] = [
  {
    name: 'ice-two-step',
    lesson: 'Two crates, two slides apiece to think about. Check where a crate will end up before you push.',
    xsb: ['########', '#@     #', '# #.   #', '#  $   #', '# $.   #', '#      #', '########'].join('\n'),
    ice: ['        ', '        ', '   ~~   ', '  ~~~   ', '  ~~~   ', '  ~~~   ', '        '],
    solution: 'ddrRurrDrdLdlllUluRrrdrUruL',
  },
  {
    name: 'ice-turnabout',
    lesson: 'You will need to approach from several sides. Plan where you must stand for the next push.',
    xsb: ['####### ', '#@    ##', '#  $$  #', '#   .  #', '# .    #', '#   #  #', '########'].join('\n'),
    ice: ['        ', '   ~~   ', '   ~~   ', '   ~~   ', '   ~~   ', '        ', '        '],
    solution: 'rrrDulldRurrDrddlLldlUluRurrrDrdL',
  },
  {
    name: 'ice-long-way',
    lesson: 'Switching between crates matters: moving one opens or closes a lane for the other.',
    xsb: ['########', '#@     #', '#  .$  #', '# $    #', '# #    #', '# .  # #', '#      #', '########'].join('\n'),
    ice: ['        ', '        ', '   ~~   ', '   ~~   ', '   ~~   ', '        ', '        ', '        '],
    solution: 'ddRuurrrdLddrUruLulllDldRrrurDrdLullDrdL',
  },
  {
    name: 'ice-three',
    lesson: 'Three crates. An early placement can block a later slide.',
    xsb: ['########', '#+     #', '#   .$ #', '#  $ $##', '#     .#', '#      #', '########'].join('\n'),
    ice: ['        ', '   ~~~  ', '   ~~~  ', '   ~~~  ', '        ', '        ', '        '],
    solution: 'rrrrrdLulllDDRdrUurDlllldRRdrURuuuLlL',
  },
  {
    name: 'ice-crossing',
    lesson: 'Three crates share the same space, so the order you move them in matters.',
    xsb: ['####### ', '#@    ##', '# $ $  #', '#  .   #', '# $    #', '#      #', '## .  .#', ' #######'].join('\n'),
    ice: ['        ', '   ~~   ', '   ~~   ', '   ~~   ', '   ~~   ', '        ', '        ', '        '],
    solution: 'rDlddRdrrrUruLuulDllDDldRurDRRurD',
  },
  {
    name: 'ice-relay',
    lesson: 'Longer chain of pushes. Use normal floor to regain control of a crate.',
    xsb: [' #######', '##@ #. #', '# $    #', '#.  $. #', '# $    #', '#      #', '#   #  #', '########'].join('\n'),
    ice: ['        ', '     ~  ', '    ~~  ', '    ~~  ', '        ', '        ', '        ', '        '],
    solution: 'DlddRRRdrUuulDldRdrUulullDldRRRdrUruuLlLulDrdL',
  },
  {
    name: 'ice-shuffle',
    lesson: 'Expect to move crates out of the way and come back to them.',
    xsb: ['#########', '#@      #', '# $   # #', '#.#. #  #', '# $ .   #', '#    $  #', '#      ##', '######## '].join('\n'),
    ice: ['         ', '         ', '         ', '   ~~    ', '   ~~    ', '   ~~    ', '         ', '         '],
    solution: 'dddRrrRlddrruLrruulDrdLLdlllUluRluuRurDdrddrruLdlLUddlUluRdrUlluuurrrdLLulD',
  },
  {
    name: 'ice-four',
    lesson: 'Four crates and constant switching between them.',
    xsb: ['########', '#   #@ #', '#  $.$ #', '#    $##', '#.#    #', '#   .$ #', '#  .   #', '########'].join('\n'),
    ice: ['        ', '        ', '   ~~~~ ', '   ~~~  ', '   ~~~~ ', '   ~~~~ ', '        ', '        '],
    solution: 'rdLDldddrruuLullluurDldlddrrruuruLlullddrRuulDldRurrrDulldllddrrruUdddrruLruLullDdLdlUdrRuuurDrddL',
  },
  {
    name: 'ice-finale',
    lesson: 'The longest push sequence, with crates repeatedly used to stop one another.',
    xsb: ['#########', '#@   .  #', '# $  $  #', '# $### ##', '#   .   #', '# #     #', '#  $ .. #', '#########'].join('\n'),
    ice: ['         ', '         ', '         ', '         ', ' ~~~~~~  ', ' ~ ~~~~  ', ' ~~      ', '         '],
    solution: 'dddddrRRRuuruuulldRurDDdrdLullllluuRRRRurDDdrdLulllDullddrRRUlulUUluRRR',
  },
];

export const CHAPTERS: readonly Chapter[] = [
  { id: 'classic', title: 'Classic', blurb: 'The original rules: push, never pull.', levels: LEVELS },
  { id: 'ice', title: 'Ice', blurb: 'Crates slide across ice until something stops them.', levels: ICE_LEVELS },
];

// Classic keeps the original `?level=N` URLs; other chapters add `?chapter=<id>`.
export function selectFromSearch(search: string): { chapter: Chapter; levelIndex: number } {
  const params = new URLSearchParams(search);
  const chapter = CHAPTERS.find((c) => c.id === params.get('chapter')) ?? CHAPTERS[0];
  const value = params.get('level') ?? '';
  const n = Number(value);
  const valid = Number.isInteger(n) && String(n) === value.trim() && n >= 1 && n <= chapter.levels.length;
  return { chapter, levelIndex: valid ? n - 1 : 0 };
}

export function levelHref(chapter: Chapter, levelIndex: number): string {
  return chapter.id === 'classic' ? `?level=${levelIndex + 1}` : `?chapter=${chapter.id}&level=${levelIndex + 1}`;
}
