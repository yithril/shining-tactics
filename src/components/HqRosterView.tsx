import { useState } from 'react';
import { lookOf, weaponOf } from '../engine/looks';
import {
  canRecruitMember,
  getCandidateTitle,
  getMemberProgress,
  getMemberPromotion,
  getMemberTitle,
  getNonLeaderCount,
  isFallen,
  getPromotionOptions,
  MAX_FORCE_SIZE,
  MAX_NON_LEADER_ALLIES,
  type RosterState,
} from '../engine/roster';
import type { AssetManifestEntry, CharacterDef, ComboTitle, Discipline, Skill } from '../schemas/gameSchemas';
import { BattlePicture, MapPicture } from './Figure';
import { WispPicture } from './WispPicture';

interface HqRosterViewProps {
  roster: RosterState;
  disciplines: readonly Discipline[];
  comboTitles: readonly ComboTitle[];
  skills: readonly Skill[];
  promoteLevel: number;
  characters: readonly CharacterDef[];
  assets: readonly AssetManifestEntry[];
  feedback: { ok: boolean; text: string } | null;
  celebrationName: string | null;
  onRecruit: (id: string) => void;
  onDismiss: (id: string) => void;
  onBoostBond: (id: string) => void;
  onPromote: (memberId: string, disciplineId: string) => void;
  onBackToTown: () => void;
}

export function HqRosterView({
  roster,
  disciplines,
  comboTitles,
  skills,
  promoteLevel,
  characters,
  assets,
  feedback,
  celebrationName,
  onRecruit,
  onDismiss,
  onBoostBond,
  onPromote,
  onBackToTown,
}: HqRosterViewProps) {
  const [promotingId, setPromotingId] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const promoting = characters.find((c) => c.id === promotingId);
  const choices = promoting ? getPromotionOptions(roster, promoting.id, disciplines, comboTitles) : [];
  const choice = choices.find((o) => o.disciplineId === picked);
  const close = () => { setPromotingId(null); setPicked(null); };
  const nonLeaderCount = getNonLeaderCount(roster);
  const activeMembers = roster.activeIds
    .map((id) => roster.candidates.find((c) => c.id === id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));
  const pool = roster.candidates.filter((c) => !roster.activeIds.includes(c.id));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div
        style={{
          background: 'var(--panel)',
          border: '1px solid var(--border)',
          borderRadius: 8,
          padding: '10px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <strong style={{ fontSize: 15 }}>The Force</strong>
          <span
            style={{
              fontSize: 12,
              padding: '3px 9px',
              borderRadius: 999,
              border: `1px solid ${nonLeaderCount >= MAX_NON_LEADER_ALLIES ? 'var(--gold)' : 'var(--border)'}`,
              background: nonLeaderCount >= MAX_NON_LEADER_ALLIES ? '#3d3012' : 'var(--bg)',
              color: nonLeaderCount >= MAX_NON_LEADER_ALLIES ? 'var(--gold)' : 'var(--success)',
              fontWeight: 600,
            }}
          >
            {roster.activeIds.length} of {MAX_FORCE_SIZE}
          </span>
        </div>

        <button
          onClick={onBackToTown}
          style={{
            padding: '5px 12px',
            borderRadius: 6,
            border: '1px solid var(--border)',
            background: 'var(--bg)',
            color: 'var(--text)',
            fontSize: 12,
          }}
        >
          ← Back to Town
        </button>
      </div>

      {celebrationName && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: 8,
            border: '1px solid var(--gold)',
            background: '#2b2410',
            color: 'var(--gold)',
            fontSize: 13,
            fontWeight: 700,
            textAlign: 'center',
          }}
        >
          ★ {celebrationName.toUpperCase()} JOINED THE SHINING FORCE! ★
        </div>
      )}

      {feedback && (
        <div
          style={{
            padding: '8px 12px',
            borderRadius: 6,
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

      {promoting && choices.length > 0 && (
        <section className="wb-panel promo" role="dialog" aria-label={`Promote ${promoting.name}`}>
          <h2>{promoting.name} is ready to be promoted</h2>
          <div className="promo-choices">
            {choices.map((o) => {
              const look = lookOf(promoting, o.promotion);
              const learns = o.newSkillIds.flatMap((id) => { const s = skills.find((x) => x.id === id); return s && !s.soon ? [s.name] : []; }).join(', ');
              return (
                <button key={o.disciplineId} className="wb-btn" aria-pressed={picked === o.disciplineId} onClick={() => setPicked(o.disciplineId)}>
                  <span><MapPicture look={look} assets={assets} /><BattlePicture look={look} assets={assets} weapon={weaponOf(undefined)} hero pose={picked === o.disciplineId ? 'attack' : 'ready'} size={112} /></span>
                  <strong>{o.resultingTitle}</strong>
                  <small>{[o.disciplineName && `Adds ${o.disciplineName}`, learns && `learns ${learns}`].filter(Boolean).join(', ')}</small>
                </button>
              );
            })}
          </div>
          {choice ? (
            <div className="row">
              <strong>Become a {choice.resultingTitle}? This cannot be undone.</strong>
              <button className="wb-btn wb-btn-gold" onClick={() => { onPromote(promoting.id, choice.disciplineId); close(); }}>Yes</button>
              <button className="wb-btn" onClick={() => setPicked(null)}>Not yet</button>
            </div>
          ) : (
            <div className="row"><button className="wb-btn" onClick={close}>Later</button></div>
          )}
        </section>
      )}

      {/* Active Force Hall */}
      <section
        style={{
          background: 'var(--panel)',
          border: '1px solid var(--border)',
          borderRadius: 8,
          padding: 12,
        }}
      >
        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--gold)', marginBottom: 8 }}>
          Fighting with you
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(195px, 1fr))', gap: 8 }}>
          {activeMembers.map((m) => {
            const title = getMemberTitle(roster, m.id, comboTitles);
            const { level, exp } = getMemberProgress(roster, m.id);
            const promoted = Boolean(roster.promotions[m.id]?.length);
            const hasChoices = getPromotionOptions(roster, m.id, disciplines, comboTitles).length > 0;
            const def = characters.find((c) => c.id === m.id);

            return (
              <div
                key={m.id}
                style={{
                  background: 'var(--bg)',
                  border: `1px solid ${m.isLeader ? 'var(--gold)' : 'var(--border)'}`,
                  borderRadius: 7,
                  padding: 9,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {isFallen(roster, m.id) ? <WispPicture color={m.wisp} /> : def && <MapPicture look={lookOf(def, getMemberPromotion(roster, m.id))} assets={assets} size={40} />}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {m.name} {m.isLeader ? '★' : ''}
                    </div>
                    <div style={{ fontSize: 10, color: promoted ? 'var(--gold)' : 'var(--muted)' }}>
                      Level {level} {title} · {exp}/100
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {isFallen(roster, m.id) ? (
                    <span style={{ flex: 1, fontSize: 10, color: '#ffb0b8', alignSelf: 'center' }}>Fallen. A priest can bring them back.</span>
                  ) : hasChoices && level >= promoteLevel ? (
                    <button
                      onClick={() => { setPicked(null); setPromotingId(m.id); }}
                      style={{
                        flex: 1,
                        padding: '4px 8px',
                        borderRadius: 5,
                        border: '1px solid var(--gold)',
                        background: '#241e0d',
                        color: 'var(--gold)',
                        fontSize: 11,
                        fontWeight: 600,
                      }}
                    >
                      Promote
                    </button>
                  ) : (
                    <span style={{ flex: 1, fontSize: 10, color: promoted ? 'var(--success)' : 'var(--muted)', alignSelf: 'center' }}>
                      {promoted ? 'Promoted' : hasChoices ? `Promotion at level ${promoteLevel}` : ''}
                    </span>
                  )}

                  {!m.isLeader && (
                    <button
                      onClick={() => onDismiss(m.id)}
                      style={{
                        padding: '4px 8px',
                        borderRadius: 5,
                        border: '1px solid #592836',
                        background: '#2b151c',
                        color: '#ffb0b8',
                        fontSize: 11,
                      }}
                    >
                      Leave
                    </button>
                  )}
                </div>

              </div>
            );
          })}
        </div>
      </section>

      {/* Recruitable Pool */}
      <section
        style={{
          background: 'var(--panel)',
          border: '1px solid var(--border)',
          borderRadius: 8,
          padding: 12,
        }}
      >
        <div style={{ fontSize: 12, fontWeight: 700, color: '#9efaff', marginBottom: 8 }}>
          Waiting to join ({pool.length})
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))', gap: 8 }}>
          {pool.map((c) => {
            const check = canRecruitMember(roster, c.id);
            const bond = roster.bonds[c.id] ?? 0;
            const rivalName = c.rivalId
              ? roster.candidates.find((r) => r.id === c.rivalId)?.name
              : null;

            return (
              <div
                key={c.id}
                style={{
                  background: 'var(--bg)',
                  border: '1px solid var(--border)',
                  borderRadius: 7,
                  padding: 9,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {isFallen(roster, c.id) ? <WispPicture color={c.wisp} size={30} /> : <span
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 4,
                      background: c.palette.primary,
                      border: `2px solid ${c.palette.accent}`,
                      display: 'inline-block',
                      flexShrink: 0,
                    }}
                  />}
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700 }}>{c.name}</div>
                    <div style={{ fontSize: 10, color: 'var(--muted)' }}>
                      {getCandidateTitle(c, comboTitles)}{bond < c.minBond && ` · Friendship ${bond}/${c.minBond}`}
                    </div>
                  </div>
                </div>

                {rivalName && (
                  <div style={{ fontSize: 10, color: '#ff9ca3' }}>
                    Will not join with {rivalName}
                  </div>
                )}

                <div style={{ fontSize: 10, color: 'var(--muted)', fontStyle: 'italic' }}>
                  {isFallen(roster, c.id) ? 'Fallen. A priest can bring them back.' : `"${c.quote}"`}
                </div>

                <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
                  {bond < c.minBond && !isFallen(roster, c.id) && (
                    <button
                      onClick={() => onBoostBond(c.id)}
                      style={{
                        flex: 1,
                        padding: '4px 6px',
                        borderRadius: 5,
                        border: '1px solid var(--border)',
                        background: '#1b2c52',
                        color: '#9efaff',
                        fontSize: 11,
                      }}
                    >
                      Talk
                    </button>
                  )}
                  <button
                    onClick={() => onRecruit(c.id)}
                    style={{
                      flex: 1,
                      padding: '4px 6px',
                      borderRadius: 5,
                      border: `1px solid ${check.ok ? 'var(--success)' : 'var(--border)'}`,
                      background: check.ok ? '#163d24' : '#1e2230',
                      color: check.ok ? '#9effba' : 'var(--muted)',
                      fontSize: 11,
                      fontWeight: 600,
                    }}
                  >
                    Recruit
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
