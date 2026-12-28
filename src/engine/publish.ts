import type { Campaign } from '../schemas/gameSchemas';

/**
 * Resolves manifest asset URLs safely across root hosting (Cloudflare Pages),
 * subpath hosting (GitHub Pages /<repo>/), and relative iframe bundles (itch.io ./).
 */
export function resolveAssetUrl(rawPath: string, baseUrl?: string): string {
  if (/^(https?:|data:|blob:)/i.test(rawPath)) {
    return rawPath;
  }
  const effectiveBase = baseUrl ?? import.meta.env?.BASE_URL ?? '/';
  const normalizedBase = effectiveBase.endsWith('/') ? effectiveBase : `${effectiveBase}/`;
  const cleanPath = rawPath.replace(/^\/+/, '');
  return `${normalizedBase}${cleanPath}`;
}

/**
 * Strips all draft acts from the campaign for player-facing builds.
 * 'act1_demo' ships only the first ready act; 'full_ready' ships every ready act.
 */
export function filterCampaignForRelease(
  campaign: Campaign,
  scope: 'act1_demo' | 'full_ready',
): Campaign {
  const readyActs = campaign.acts.filter((act) => act.releaseStatus === 'ready');
  return {
    ...campaign,
    acts: scope === 'act1_demo' ? readyActs.slice(0, 1) : readyActs,
  };
}

/**
 * Validates Shining Force dialogue box constraints (default max 3 lines x 34 chars).
 */
export function validateDialogueLines(
  entries: Array<{ source: string; lines: string[] }>,
  maxLines = 3,
  maxChars = 34,
): string[] {
  const errors: string[] = [];
  for (const entry of entries) {
    if (entry.lines.length > maxLines) {
      errors.push(`${entry.source}: ${entry.lines.length} lines exceeds max ${maxLines}`);
    }
    entry.lines.forEach((line, idx) => {
      if (line.length > maxChars) {
        errors.push(
          `${entry.source} line ${idx + 1}: ${line.length} chars exceeds max ${maxChars} ("${line}")`,
        );
      }
    });
  }
  return errors;
}
