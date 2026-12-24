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
];
