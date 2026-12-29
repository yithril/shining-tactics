import { useEffect, useState } from 'react';
import type { BattleEngine } from '../../engine/battleEngine';
import { HEALTH } from '../../engine/looks';
import type { GameEventBus, GameEvents } from '../../engine/events';
import type { AssetManifestEntry } from '../../schemas/gameSchemas';
import { FacePicture, MapPicture } from '../Figure';

/** Whose turn it is: face, name, HP and MP, over the corner of the battle. */
export function TurnCard({ engine, bus, assets }: { engine: BattleEngine; bus: GameEventBus; assets: readonly AssetManifestEntry[] }) {
  const [card, setCard] = useState<GameEvents['turn:card']>(null);
  useEffect(() => {
    bus.on('turn:card', setCard);
    return () => bus.off('turn:card', setCard);
  }, [bus]);

  const unit = card && engine.getUnit(card.unitId);
  if (!unit) return null;
  const hasFace = assets.some((a) => a.id === unit.look.portraitAssetId);
  return (
    <div className="wb-retro-box turn-card" data-side={card.side} data-foe={unit.faction === 'enemy'}>
      <div className="turn-face">
        {hasFace ? <FacePicture look={unit.look} assets={assets} /> : <MapPicture look={unit.look} assets={assets} still />}
      </div>
      <div className="turn-facts">
        <b>{unit.name}</b>
        <Line label="HP" now={unit.hp} max={unit.stats.hp} color={hex(HEALTH.left)} lost={hex(HEALTH.lost)} />
        <Line label="MP" now={unit.mp} max={unit.stats.mp} color="#62b6ff" />
      </div>
    </div>
  );
}

const hex = (colour: number) => `#${colour.toString(16).padStart(6, '0')}`;

function Line({ label, now, max, color, lost }: { label: string; now: number; max: number; color: string; lost?: string }) {
  return (
    <div className="turn-line">
      {label}
      <span>{now}/{max}</span>
      <i style={{ background: max > 0 ? lost : undefined }}><i style={{ width: `${max > 0 ? Math.min(100, (now / max) * 100) : 0}%`, background: color }} /></i>
    </div>
  );
}
