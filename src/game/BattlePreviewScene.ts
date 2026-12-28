import Phaser from 'phaser';
import { useFullDetail } from './artStyleConfig';
import type { BattleMap, CharacterDef, TileDef } from '../schemas/gameSchemas';
import type { GameEventBus } from '../engine/events';
import { buildTileRegistryByCode } from '../engine/tiles';

export interface BattlePreviewConfig {
  map: BattleMap;
  tiles: readonly TileDef[];
  characters: readonly CharacterDef[];
  bus: GameEventBus;
}

export class BattlePreviewScene extends Phaser.Scene {
  private readonly cfg: BattlePreviewConfig;
  private cursorGfx!: Phaser.GameObjects.Graphics;
  private selectedId: string | null = null;
  private unitSprites = new Map<string, Phaser.GameObjects.Container>();
  private placementByChar = new Map<string, { col: number; row: number }>();

  constructor(cfg: BattlePreviewConfig) {
    super({ key: 'BattlePreviewScene' });
    this.cfg = cfg;
  }

  create() {
    useFullDetail(this);
    const { map, tiles, characters, bus } = this.cfg;
    const byCode = buildTileRegistryByCode(tiles);
    const charById = new Map(characters.map((c) => [c.id, c]));
    const ts = map.tileSize;

    // 1. Draw crisp 32x32 tile map layer
    const tileGfx = this.add.graphics();
    for (let r = 0; r < map.rows; r++) {
      const rowStr = map.rowsData[r] ?? '';
      for (let c = 0; c < map.cols; c++) {
        const code = rowStr[c] ?? 'G';
        const def = byCode.get(code) ?? tiles[0];
        const x = c * ts;
        const y = r * ts;
        this.drawPixelTile(tileGfx, def, x, y, r * 17 + c * 13);
      }
    }

    // 2. Spawn procedural Genesis-style unit sprites
    const highestAgiUnit = [...map.placements]
      .map((p) => charById.get(p.characterId))
      .filter((c): c is CharacterDef => Boolean(c))
      .sort((a, b) => b.stats.agi - a.stats.agi)[0];

    this.selectedId = highestAgiUnit?.id ?? null;

    for (const p of map.placements) {
      const char = charById.get(p.characterId);
      if (!char) continue;
      this.placementByChar.set(char.id, { col: p.col, row: p.row });

      const cx = p.col * ts + ts / 2;
      const cy = p.row * ts + ts / 2;
      const container = this.createUnitSprite(char, cx, cy);
      container.setSize(ts, ts);
      container.setInteractive({ useHandCursor: true });
      container.on('pointerdown', () => {
        this.selectedId = char.id;
        bus.emit('unit:selected', { characterId: char.id });
        this.redrawCursor();
      });

      this.unitSprites.set(char.id, container);

      // Subtle classic Shining Force march-in-place idle bob
      this.tweens.add({
        targets: container,
        y: cy - 2,
        duration: 420,
        yoyo: true,
        repeat: -1,
        ease: 'Stepped',
        easeParams: [1],
        delay: (p.col * 70) % 280,
      });
    }

    // 3. Turn / Selection Cursor
    this.cursorGfx = this.add.graphics();
    this.redrawCursor();

    this.time.addEvent({
      delay: 350,
      loop: true,
      callback: () => {
        this.cursorGfx.setVisible(!this.cursorGfx.visible);
      },
    });

    if (this.selectedId) {
      bus.emit('unit:selected', { characterId: this.selectedId });
    }
  }

  private redrawCursor() {
    this.cursorGfx.clear();
    if (!this.selectedId) return;
    const pos = this.placementByChar.get(this.selectedId);
    if (!pos) return;
    const ts = this.cfg.map.tileSize;
    const x = pos.col * ts;
    const y = pos.row * ts;

    this.cursorGfx.fillStyle(0xffe875, 1);
    // Crisp corner brackets
    this.cursorGfx.fillRect(x, y, 8, 2);
    this.cursorGfx.fillRect(x, y, 2, 8);
    this.cursorGfx.fillRect(x + ts - 8, y, 8, 2);
    this.cursorGfx.fillRect(x + ts - 2, y, 2, 8);
    this.cursorGfx.fillRect(x, y + ts - 2, 8, 2);
    this.cursorGfx.fillRect(x, y + ts - 8, 2, 8);
    this.cursorGfx.fillRect(x + ts - 8, y + ts - 2, 8, 2);
    this.cursorGfx.fillRect(x + ts - 2, y + ts - 8, 2, 8);
  }

  private hex(color: string): number {
    return parseInt(color.replace('#', ''), 16);
  }

  private drawPixelTile(
    g: Phaser.GameObjects.Graphics,
    def: TileDef,
    x: number,
    y: number,
    seed: number,
  ) {
    const base = this.hex(def.palette.base);
    const accent = this.hex(def.palette.accent);
    const hi = this.hex(def.palette.highlight);

    g.fillStyle(base, 1);
    g.fillRect(x, y, 32, 32);

    if (def.id === 'grass') {
      g.fillStyle(accent, 1);
      g.fillRect(x + ((seed * 7) % 24), y + 6, 3, 2);
      g.fillRect(x + ((seed * 11) % 22), y + 18, 3, 2);
      g.fillStyle(hi, 1);
      if (seed % 4 === 1) g.fillRect(x + 12, y + 20, 2, 2);
    } else if (def.id === 'road') {
      g.fillStyle(accent, 1);
      g.fillRect(x + 3, y + 6, 7, 4);
      g.fillRect(x + 18, y + 14, 8, 4);
      g.fillRect(x + 6, y + 22, 6, 4);
      g.fillStyle(hi, 1);
      g.fillRect(x + 3, y + 6, 5, 1);
    } else if (def.id === 'bridge') {
      g.fillStyle(this.hex('#1b5ca8'), 1);
      g.fillRect(x, y, 32, 32);
      g.fillStyle(base, 1);
      g.fillRect(x, y + 4, 32, 24);
      g.fillStyle(accent, 1);
      for (let i = 0; i < 4; i++) g.fillRect(x + i * 8, y + 6, 6, 20);
      g.fillStyle(hi, 1);
      g.fillRect(x, y + 1, 32, 4);
      g.fillRect(x, y + 27, 32, 4);
    } else if (def.id === 'water') {
      g.fillStyle(accent, 1);
      g.fillRect(x + 2, y + 2, 28, 28);
      g.fillStyle(hi, 1);
      g.fillRect(x + ((seed * 5) % 18) + 2, y + 8, 7, 2);
      g.fillRect(x + ((seed * 9) % 18) + 2, y + 21, 6, 2);
    } else if (def.id === 'mountain') {
      g.fillStyle(this.hex('#347d43'), 1);
      g.fillRect(x, y, 32, 32);
      g.fillStyle(base, 1);
      g.fillRect(x + 3, y + 18, 26, 12);
      g.fillStyle(accent, 1);
      g.fillRect(x + 7, y + 10, 18, 14);
      g.fillStyle(hi, 1);
      g.fillRect(x + 11, y + 4, 10, 8);
    }
  }

  private createUnitSprite(
    char: CharacterDef,
    cx: number,
    cy: number,
  ): Phaser.GameObjects.Container {
    const g = this.add.graphics();
    const ox = -16;
    const oy = -16;

    // Shadow
    g.fillStyle(0x050912, 0.45);
    g.fillRect(ox + 5, oy + 26, 22, 4);

    // Centaur body or humanoid legs
    if (char.movementClass === 'mounted') {
      g.fillStyle(this.hex(char.spritePalette.secondary), 1);
      g.fillRect(ox + 4, oy + 16, 19, 8);
      g.fillRect(ox + 6, oy + 23, 3, 6);
      g.fillRect(ox + 18, oy + 23, 3, 6);
    } else {
      g.fillStyle(this.hex('#222838'), 1);
      g.fillRect(ox + 11, oy + 20, 4, 8);
      g.fillRect(ox + 17, oy + 20, 4, 8);
    }

    // Cape / Cloak
    g.fillStyle(this.hex(char.spritePalette.cape), 1);
    g.fillRect(ox + 8, oy + 9, 16, 11);

    // Torso
    g.fillStyle(this.hex(char.spritePalette.primary), 1);
    g.fillRect(ox + 10, oy + 9, 12, 11);

    // Head
    g.fillStyle(char.portraitMood === 'goblin' ? 0x5aa343 : 0xf2c39e, 1);
    g.fillRect(ox + 12, oy + 3, 8, 7);

    // Accent Helm / Plume / Horns
    g.fillStyle(this.hex(char.spritePalette.accent), 1);
    g.fillRect(ox + 11, oy + 1, 10, 3);
    if (char.isBoss) {
      g.fillRect(ox + 8, oy + 0, 3, 5);
      g.fillRect(ox + 21, oy + 0, 3, 5);
    }

    // Faction tiny bottom indicator pip
    g.fillStyle(char.faction === 'player' ? 0x4e8dff : 0xe84855, 1);
    g.fillRect(ox + 4, oy + 29, 24, 2);

    return this.add.container(cx, cy, [g]);
  }
}
