export type Direction = 'up' | 'down' | 'left' | 'right';

export interface Position {
  row: number;
  col: number;
}

export interface Snapshot {
  player: Position;
  boxes: Position[];
  moves: number;
  pushes: number;
}

export interface GameState {
  width: number;
  height: number;
  walls: Position[];
  goals: Position[];
  boxes: Position[];
  player: Position;
  moves: number;
  pushes: number;
  history: Snapshot[];
  initial: Snapshot;
}

export interface LevelDef {
  name: string;
  xsb: string;
  solution: string;
}
