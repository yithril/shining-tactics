import { cantSell } from '../engine/carry';
import { useState } from 'react';
import type { EconomyState } from '../engine/economy';
import type { ItemDef } from '../schemas/gameSchemas';

interface ShopForgeViewProps {
  economy: EconomyState;
  items: readonly ItemDef[];
  /** What is for sale here. */
  stock: readonly ItemDef[];
  shopName: string;
  feedback: { ok: boolean; text: string } | null;
  onBuy: (item: ItemDef) => void;
  onSell: (instanceId: string) => void;
  onUpgrade: (instanceId: string) => void;
}

export function ShopForgeView({
  economy,
  items,
  stock,
  shopName,
  feedback,
  onBuy,
  onSell,
  onUpgrade,
}: ShopForgeViewProps) {
  const [tab, setTab] = useState<'shop' | 'forge'>('shop');

  const formatBonus = (att?: number, def?: number, mp?: number, healHp?: number) => {
    const parts: string[] = [];
    if (att) parts.push(`+${att} ATT`);
    if (def) parts.push(`+${def} DEF`);
    if (mp) parts.push(`+${mp} MP`);
    if (healHp) parts.push(`Heals ${healHp}`);
    return parts.join(' · ') || 'Consumable';
  };

  return (
    <main style={{ maxWidth: 880, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div
        style={{
          background: 'var(--panel)',
          border: '1px solid var(--border)',
          borderRadius: 10,
          padding: '12px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            onClick={() => setTab('shop')}
            style={{
              padding: '6px 14px',
              borderRadius: 7,
              border: `1px solid ${tab === 'shop' ? 'var(--accent)' : 'var(--border)'}`,
              background: tab === 'shop' ? '#1b315e' : 'var(--bg)',
              color: tab === 'shop' ? '#9efaff' : 'var(--text)',
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            Town Shop (Buy / Sell)
          </button>
          <button
            onClick={() => setTab('forge')}
            style={{
              padding: '6px 14px',
              borderRadius: 7,
              border: `1px solid ${tab === 'forge' ? 'var(--gold)' : 'var(--border)'}`,
              background: tab === 'forge' ? '#332810' : 'var(--bg)',
              color: tab === 'forge' ? 'var(--gold)' : 'var(--text)',
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            HQ Forge · Garrick
          </button>
        </div>

        <strong style={{ fontSize: 14, color: 'var(--gold)' }}>Gold: {economy.gold}G</strong>
      </div>

      {feedback && (
        <div
          style={{
            padding: '8px 12px',
            borderRadius: 7,
            border: `1px solid ${feedback.ok ? 'var(--success)' : '#e84855'}`,
            background: feedback.ok ? '#112e1d' : '#381822',
            color: feedback.ok ? '#9effba' : '#ffb0b8',
            fontSize: 12,
            fontWeight: 600,
          }}
        >
          {feedback.text}
        </div>
      )}

      {tab === 'shop' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 14 }}>
          <section style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 10, padding: 14 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#9efaff', marginBottom: 10 }}>
              {shopName}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {!stock.length && <span style={{ fontSize: 12, color: 'var(--muted)' }}>Nothing for sale yet.</span>}
              {stock.map((item) => (
                <div
                  key={item.id}
                  style={{
                    background: 'var(--bg)',
                    border: '1px solid var(--border)',
                    borderRadius: 7,
                    padding: '8px 10px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{item.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                      {formatBonus(item.statBonus.att, item.statBonus.def, item.statBonus.mp, item.statBonus.healHp)}
                    </div>
                  </div>
                  <button
                    disabled={economy.gold < item.buyPrice}
                    onClick={() => onBuy(item)}
                    style={{
                      padding: '5px 12px',
                      borderRadius: 6,
                      border: '1px solid var(--border)',
                      background: economy.gold >= item.buyPrice ? '#163d24' : '#1e2230',
                      color: economy.gold >= item.buyPrice ? '#9effba' : 'var(--muted)',
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    Buy {item.buyPrice}G
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 10, padding: 14 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--gold)', marginBottom: 10 }}>
              Party Satchel ({economy.inventory.length})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {economy.inventory.length === 0 && (
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>No items yet.</span>
              )}
              {economy.inventory.map((inst) => {
                const def = items.find((d) => d.id === inst.itemId);
                const sellVal = inst.tier > 0 ? Math.round((def?.sellPrice ?? 15) * 1.75) : (def?.sellPrice ?? 15);
                return (
                  <div
                    key={inst.instanceId}
                    style={{
                      background: 'var(--bg)',
                      border: `1px solid ${inst.tier > 0 ? 'var(--gold)' : 'var(--border)'}`,
                      borderRadius: 7,
                      padding: '8px 10px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: inst.tier > 0 ? 'var(--gold)' : 'var(--text)' }}>
                        {inst.tier > 0 ? '★ ' : ''}{inst.name}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                        {formatBonus(inst.bonusAtt, inst.bonusDef, inst.bonusMp)}
                      </div>
                    </div>
                    {!def || cantSell(def) ? <span style={{ fontSize: 12, color: 'var(--gold)' }}>{def?.oneOfAKind ? 'One of a kind' : 'To keep'}</span> : <button
                      onClick={() => onSell(inst.instanceId)}
                      style={{
                        padding: '5px 12px',
                        borderRadius: 6,
                        border: '1px solid var(--border)',
                        background: '#2b1c20',
                        color: '#ffbc6b',
                        fontSize: 12,
                      }}
                    >
                      Sell {sellVal}G
                    </button>}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {tab === 'forge' && (
        <section style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 10, padding: 14 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--gold)', marginBottom: 10 }}>
            Garrick&apos;s HQ Forge · Gold Upgrades Only (No Foraging)
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {economy.inventory.filter((i) => items.find((d) => d.id === i.itemId)?.upgradeTo).length === 0 && (
              <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                Buy a weapon or shield in the Town Shop to forge upgrades here.
              </span>
            )}
            {economy.inventory.map((inst) => {
              const def = items.find((d) => d.id === inst.itemId);
              const upg = def?.upgradeTo;
              if (!upg) return null;
              const canAfford = economy.gold >= upg.cost && inst.tier === 0;
              return (
                <div
                  key={inst.instanceId}
                  style={{
                    background: 'var(--bg)',
                    border: `1px solid ${inst.tier > 0 ? 'var(--gold)' : 'var(--border)'}`,
                    borderRadius: 7,
                    padding: '10px 12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>
                      {inst.tier > 0 ? `★ ${inst.name} (Forged)` : `${inst.name} → ${upg.name}`}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                      {inst.tier > 0
                        ? formatBonus(inst.bonusAtt, inst.bonusDef, inst.bonusMp)
                        : `Upgrade bonus: ${formatBonus(upg.bonusDelta.att, upg.bonusDelta.def, upg.bonusDelta.mp)}`}
                    </div>
                  </div>
                  {inst.tier === 0 && (
                    <button
                      disabled={!canAfford}
                      onClick={() => onUpgrade(inst.instanceId)}
                      style={{
                        padding: '6px 14px',
                        borderRadius: 6,
                        border: '1px solid var(--gold)',
                        background: canAfford ? '#332810' : '#1e2230',
                        color: canAfford ? 'var(--gold)' : 'var(--muted)',
                        fontSize: 12,
                        fontWeight: 700,
                      }}
                    >
                      Forge {upg.cost}G
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
}
