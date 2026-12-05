import { XMLParser } from "fast-xml-parser";

export type MarketEvent = { id: string; symbol: string; title: string; date: string; category: string; source: string; url: string };
export type Ownership = { symbol: string; date: string; promoter: number | null; fii: number | null; dii: number | null; pledged: number | null; url: string; status: string };
export type Flow = { segment: "Cash" | "Index F&O" | "Stock F&O"; date: string; fii: number | null; dii: number | null; url: string; basis: string };
export function numeric(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && (!value.trim() || value === "-")) return null;
  const n = Number(String(value).replaceAll(",", ""));
  return Number.isFinite(n) ? n : null;
}
export function exchangeDate(value: unknown): string {
  if (typeof value !== "string") return "";
  const parts = /^(\d{2})-([A-Za-z]{3})-(\d{4})/.exec(value);
  if (!parts) return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
  const month = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"].indexOf(parts[2]?.toLowerCase() ?? "") + 1;
  return month ? `${parts[3]}-${String(month).padStart(2,"0")}-${parts[1]}` : "";
}
export function officialUrl(value: unknown, fallback: string): string {
  try { const u = new URL(String(value)); return u.protocol === "https:" && ["nseindia.com","www.nseindia.com","nsearchives.nseindia.in","archives.nseindia.com","www.rbi.org.in","rbi.org.in"].includes(u.hostname) ? u.href : fallback; } catch { return fallback; }
}
export function categoryFor(text: string): string {
  if (/results|earnings/i.test(text)) return "Results";
  if (/dividend/i.test(text)) return "Dividend";
  if (/split|sub-division/i.test(text)) return "Stock Split";
  if (/bonus/i.test(text)) return "Bonus";
  if (/annual general|\bagm\b/i.test(text)) return "AGM";
  if (/record date/i.test(text)) return "Record Date";
  return "Board Meet";
}
export function normalizeEvents(rows: Record<string, unknown>[], source: string, url: string): MarketEvent[] {
  return rows.flatMap(row => {
    const symbol = String(row['symbol'] ?? row['bm_symbol'] ?? "").toUpperCase();
    const text = String(row['subject'] ?? row['purpose'] ?? row['bm_desc'] ?? row['bm_purpose'] ?? "Corporate event");
    const title = `${row['company'] ?? row['comp'] ?? row['sm_name'] ?? symbol} · ${text}`;
    const category = categoryFor(text);
    const dates = row['exDate'] ? [{date:row['exDate'],category}, {date:row['recDate'],category:"Record Date"}] : [{date:row['date'] ?? row['bm_date'],category}];
    return dates.flatMap(d => {
      const date = exchangeDate(d.date); if (!date) return [];
      return [{id:`${symbol}:${date}:${d.category}:${text}`,symbol,title,date,category:d.category,source,url:officialUrl(row['attachment'],url)}];
    });
  });
}
export function filterEvents(events: MarketEvent[], today: string, pickedDate = ""): MarketEvent[] {
  const unique = new Map<string, MarketEvent>();
  events.filter(e => pickedDate ? e.date === pickedDate : e.date >= today).forEach(e => unique.set(e.id,e));
  return [...unique.values()].sort((a,b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}
export function parseOwnershipXml(xml: string): Pick<Ownership,"fii" | "dii" | "promoter" | "pledged"> {
  const root = new XMLParser({ignoreAttributes:false,removeNSPrefix:true,parseTagValue:false}).parse(xml) as Record<string, unknown>;
  const xbrl = root['xbrl'] as Record<string, unknown> | undefined;
  const facts: {tag:string;context:string;value:unknown}[] = [];
  for (const [tag, entries] of Object.entries(xbrl ?? {})) {
    for (const entry of Array.isArray(entries) ? entries : [entries]) {
      if (entry && typeof entry === "object" && '@_contextRef' in entry) facts.push({tag,context:String(entry['@_contextRef']),value:entry['#text']});
    }
  }
  const percent = (context: string) => {
    const value = numeric(facts.find(f => f.tag === "ShareholdingAsAPercentageOfTotalNumberOfShares" && f.context === context)?.value);
    return value !== null && value >= 0 && value <= 1 ? Math.round(value * 10000) / 100 : null;
  };
  const one = percent("InstitutionsForeignPortfolioInvestorCategoryOne_ContextI"), two = percent("InstitutionsForeignPortfolioInvestorCategoryTwo_ContextI");
  const noPledge = facts.some(f => /^WhetherAnySharesHeldByPromotersAreEncumberedUnderPledged(ForPromoterAndPromoterGroup)?$/.test(f.tag) && f.value === "false");
  const pledgedFact = facts.find(f => /PercentageOfSharesPledged/.test(f.tag) && f.context === "ShareholdingOfPromoterAndPromoterGroup_ContextI");
  const pledged = numeric(pledgedFact?.value);
  return {promoter:percent("ShareholdingOfPromoterAndPromoterGroup_ContextI"),dii:percent("InstitutionsDomestic_ContextI"),fii:one !== null && two !== null ? Math.round((one+two)*100)/100 : null,pledged:noPledge ? 0 : pledged !== null && pledged <= 1 ? pledged * 100 : null};
}
export function derivativeTotals(rows: unknown[][]): { index: number | null; stock: number | null } {
  const net = (labels: string[]) => {
    const values = labels.map(label => {
      const row = rows.find(r => r[0] === label); const buy = numeric(row?.[2]), sell = numeric(row?.[4]);
      return buy !== null && sell !== null ? buy-sell : null;
    });
    return values.every(v => v !== null) ? Math.round(values.reduce<number>((sum,v) => sum+(v??0),0)*100)/100 : null;
  };
  return {index:net(["INDEX FUTURES","INDEX OPTIONS"]),stock:net(["STOCK FUTURES","STOCK OPTIONS"])};
}