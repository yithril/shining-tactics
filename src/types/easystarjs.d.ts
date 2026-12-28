declare module 'easystarjs' {
  export interface EasyStarPathPoint {
    x: number;
    y: number;
  }

  export class js {
    setGrid(grid: number[][]): void;
    setAcceptableTiles(tiles: number[]): void;
    setTileCost(tileType: number, cost: number): void;
    avoidAdditionalPoint(x: number, y: number): void;
    stopAvoidingAllAdditionalPoints(): void;
    enableSync(): void;
    findPath(
      startX: number,
      startY: number,
      endX: number,
      endY: number,
      callback: (path: EasyStarPathPoint[] | null) => void,
    ): void;
    calculate(): void;
  }

  export default { js };
}
