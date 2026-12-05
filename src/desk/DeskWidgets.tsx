import { Button } from "@/components/ui/button";
import { StockLink } from "./StockLink";
import { sizingVerdict, THEME_LIMIT, type Holding } from "./data";
import { themeWeights } from "./Portfolio";
import type { ArchivedArticle } from "./news-model";
import { OfficialEventCalendar, InstitutionalFlows, ShareholdingTable } from "./Intelligence";
export function HealthReview({holdings}:{holdings:Holding[]}) {
  const {total,m} = themeWeights(holdings);
  return <section className="space-y-4 weekly-review"><div className="flex flex-wrap justify-between gap-3"><h2 className="text-2xl font-bold">Weekly Portfolio Review</h2><Button variant="outline" onClick={()=>window.print()}>Print / Export Weekly Review</Button></div><h3 className="font-bold border-b">Theme concentration fixes</h3>{Object.entries(m).map(([theme,w])=><p key={theme} className={w>THEME_LIMIT ? "text-loss text-sm" : "text-sm"}>{theme}: {w.toFixed(1)}% · {w>THEME_LIMIT ? `Review exposure above ${THEME_LIMIT}%` : "Within theme limit"}</p>)}<h3 className="font-bold border-b">Position sizing fixes</h3>{holdings.filter(h=>h.kind!=="watchlist").map(h=><p key={h.id} className="text-sm"><StockLink symbol={h.symbol}/> · {sizingVerdict(h.qty*h.ltp*100/total,h.conviction)}</p>)}<h3 className="font-bold border-b">Watchlist risk review</h3>{holdings.filter(h=>h.kind==="watchlist").map(h=><p key={h.id} className="text-sm"><StockLink symbol={h.symbol}/> · {h.preMortem}</p>)}</section>;
}
export function EventCalendar({holdings}:{articles:ArchivedArticle[];holdings:Holding[]}) {
  return <OfficialEventCalendar holdings={holdings}/>;
}
export function SmartMoney({holdings}:{holdings:Holding[]}) {
  return <section className="space-y-5"><h2 className="text-2xl font-bold">Smart Money</h2><InstitutionalFlows/><ShareholdingTable holdings={holdings}/></section>;
}
