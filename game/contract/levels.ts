import type { LevelDef } from './types';

export const LEVELS: readonly LevelDef[] = [
  {
    name: 'trivial',
    xsb: ['#####', '#@$.#', '#####'].join('\n'),
    solution: 'R',
  },
  {
    name: 'medium',
    xsb: ['#######', '#.   ##', '##$# ##', '##@$ .#', '#######'].join('\n'),
    solution: 'UdRRuulL',
  },
  {
    name: 'three-boxes',
    xsb: ['  ####', '###  #', '# $  #', '# #$.##', '# . $ @#', '# .  ###', '######'].join('\n'),
    solution: 'lLLdlluuuRRurDlDDrdL',
  },
  {
    name: 'side-by-side',
    xsb: ['  #####', '###@  #', '# $ # #', '# #. .#', '#  $  #', '#  $. #', '#######'].join('\n'),
    solution: 'ddrddLUlldRRuUrruullDDrdLdlluuuRlddRRurrddLUruuullDDRddLUlldRR',
  },
  {
    name: 'double-line',
    xsb: [' ######', '##@.. #', '#   # #', '#   $ #', '## #$##', '#     #', '#  .$ #', '#######'].join('\n'),
    solution: 'ddddrrrdLLuluuuurrrddLDuLulldRddrdrruLuuLulldRddldRRluuuuurrrddlddLdlUUUluRurrrddlLUdrddrdLulluUluRuRlddrU',
  },
  {
    name: 'cross-corridor',
    xsb: ['########', '#      #', '#. #$  #', '#    .##', '#. #  ##', '# $##$@#', '#.   $ #', '########'].join('\n'),
    solution: 'dLUUUllluurrDurrdLdLLLdlddrUUlURuulDDDuuurrrrddlLLdlUdrddlUruuuurrDrddddLLLuuurR',
  },
  {
    name: 'split-warehouse',
    xsb: ['########', '#@  .  #', '#    . #', '# $ #  #', '# $  # #', '# $$ #.#', '#  #  .#', '########'].join('\n'),
    solution: 'dddRUUddlddrUUUluRRRRdrdddlluLUUluRRurrDDDDuuuulldRurDDDuulllddllddrUUUluuRRlldRRR',
  },
];