/**
 * Rótulo de campanha: corta o utm_campaign cru no padrão "SIGLA 12"
 * (ex.: "RESGATE LUNA CBO 12 | AD 03 | quente" → "RESGATE LUNA CBO 12"), para
 * agrupar os anúncios de uma mesma campanha. Porta de records-table.tsx.
 */
export function campaignLabel(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let value: string;
  try {
    value = decodeURIComponent(raw.replace(/\+/g, ' '));
  } catch {
    value = raw.replace(/\+/g, ' ');
  }
  value = value.trim();
  const match = value.match(/^(.*?\b[A-Z]{2,5}\s*\d+)/i);
  return (match ? match[1] : value).trim();
}

/** Agrupa valores crus por rótulo, ordenado por rótulo (pt-BR). */
export function groupCampaigns(raws: readonly string[]): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  for (const raw of raws) {
    const label = campaignLabel(raw);
    if (!label) continue;
    const list = groups.get(label);
    if (list) list.push(raw);
    else groups.set(label, [raw]);
  }
  return new Map([...groups.entries()].sort(([a], [b]) => a.localeCompare(b, 'pt-BR')));
}
