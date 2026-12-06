import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CalendarIcon, RefreshCw } from "lucide-react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { getInstitutionalFlows, getMarketEvents, getOwnership } from "./intelligence.functions";
import { filterEvents, type Flow } from "./intelligence-model";
import { istDate } from "./news-model";
import { StockLink } from "./StockLink";
import type { Holding } from "./data";

const amount = (value: number | null) => value === null ? "—" : `${value > 0 ? "+" : ""}${value.toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2})}`;
function FlowNumber({value}:{value:number|null}) {
  return <span className={value === null ? "text-muted-foreground" : value < 0 ? "text-loss" : "text-gain"}>{amount(value)}</span>;
}
export function InstitutionalFlows({compact=false}:{compact?:boolean}) {
  const read = useServerFn(getInstitutionalFlows);
  const query = useQuery({queryKey:["institutional-flows"],queryFn:() => read(),staleTime:15*60000});
  const [segment,setSegment] = useState<Flow['segment']>("Cash");
  const rows = query.data?.flows ?? [];
  return <div className="space-y-2">
    {!compact && <div className="flex flex-wrap gap-2">{(["Cash","Index F&O","Stock F&O"] as const).map(s => <Button key={s} size="sm" variant={segment===s ? "default":"outline"} onClick={()=>setSegment(s)}>{s}</Button>)}<Button size="icon" variant="ghost" aria-label="Refresh institutional figures" disabled={query.isFetching} onClick={()=>void query.refetch()}><RefreshCw className={query.isFetching ? "animate-spin":""}/></Button></div>}
    <table className="w-full text-xs"><thead><tr className="border-b text-left"><th className="py-1">₹ Cr net</th><th className="text-right">FII</th><th className="text-right">DII</th></tr></thead><tbody>{rows.filter(row=>compact || row.segment===segment).map(row=><tr key={row.segment} className="border-b"><td className="py-2"><a className="underline" href={row.url} target="_blank" rel="noopener noreferrer" title={row.basis}>{row.segment} ↗</a><span className="block text-muted-foreground">{row.date || "No dated report"}</span></td><td className="text-right whitespace-nowrap"><FlowNumber value={row.fii}/></td><td className="text-right whitespace-nowrap"><FlowNumber value={row.dii}/></td></tr>)}</tbody></table>
    {query.isPending && <p role="status" className="text-xs text-muted-foreground">Loading exchange figures…</p>}
    {query.isError && <p className="text-xs text-muted-foreground">Exchange figures unavailable.</p>}
    <p className="text-xs text-muted-foreground">Cash: provisional net purchases. F&O: traded notional, not cash flow; DII ₹ Cr unavailable in the official report.</p>
  </div>;
}
function OwnershipRow({holding}:{holding:Holding}) {
  const read = useServerFn(getOwnership);
  const query = useQuery({queryKey:["ownership",holding.symbol.toUpperCase()],queryFn:()=>read({data:{symbol:holding.symbol}}),staleTime:6*3600000});
  const row = query.data;
  const pct = (v:number|null|undefined) => v == null ? "—" : `${v.toFixed(2)}%`;
  return <tr className="border-b"><td className="p-2"><StockLink symbol={holding.symbol}/><span className="block text-xs text-muted-foreground">{holding.kind === "watchlist" ? "Watchlist":"Holding"}</span></td>{[row?.fii,row?.dii,row?.promoter,row?.pledged].map((v,i)=><td key={i} className="p-2 tabular-nums">{query.isPending ? "…":pct(v)}</td>)}<td className="p-2 text-xs">{row?.date || "—"}<span className="block text-muted-foreground">{query.isPending ? "Fetching filing…":row?.status ?? "Report unavailable"}</span></td><td className="p-2"><a className="underline text-xs" href={row?.url ?? `https://www.nseindia.com/companies-listing/corporate-filings-shareholding-pattern?symbol=${encodeURIComponent(holding.symbol)}`} target="_blank" rel="noopener noreferrer">Verify on NSE/BSE ↗</a></td></tr>;
}
export function ShareholdingTable({holdings}:{holdings:Holding[]}) {
  const unique = [...new Map(holdings.map(h=>[h.symbol.toUpperCase(),h])).values()];
  return <section className="space-y-3"><h3 className="font-bold">My Portfolio Stocks — Institutional & Promoter Holding</h3><div className="overflow-x-auto"><table className="w-full min-w-[720px] text-sm"><thead className="border-b-2 text-left"><tr>{["Stock","FII / FPI %","DII %","Promoter %","Pledged %¹","As of","Official filing"].map(label=><th className="p-2" key={label}>{label}</th>)}</tr></thead><tbody>{unique.map(h=><OwnershipRow key={h.symbol} holding={h}/>)}</tbody></table></div>{!unique.length && <p className="text-sm text-muted-foreground">Add portfolio or watchlist stocks to see their exchange filings.</p>}<p className="text-xs text-muted-foreground">Latest reported quarter, not live ownership. FII/FPI includes categories I + II; DII uses domestic institutions. ¹ Pledged as a percentage of promoter shares. — means the filing could not supply a verified value.</p></section>;
}
export function OfficialEventCalendar({holdings}:{holdings:Holding[]}) {
  const [date,setDate] = useState<Date>(); const [mode,setMode] = useState<"all"|"date">("all"); const [open,setOpen] = useState(false);
  const [limits,setLimits] = useState({tracked:40,general:40});
  const read = useServerFn(getMarketEvents);
  const query = useQuery({queryKey:["official-market-events"],queryFn:()=>read(),staleTime:15*60000});
  const events = filterEvents(query.data?.events ?? [],istDate(),mode === "date" && date ? format(date,"yyyy-MM-dd") : "");
  const tracked = new Set(holdings.map(h=>h.symbol.toUpperCase()));
  const groups = [{key:"tracked" as const,title:"⭐ My Watchlist Events",rows:events.filter(e=>tracked.has(e.symbol))},{key:"general" as const,title:"🌐 General Market Events",rows:events.filter(e=>!tracked.has(e.symbol))}];
  return <section className="space-y-4"><h2 className="text-2xl font-bold">Dual Event Calendar</h2><div className="flex flex-wrap items-center gap-2"><Button size="sm" variant={mode === "all" ? "default":"outline"} onClick={()=>{setMode("all");setLimits({tracked:40,general:40});}}>All Upcoming</Button><Popover open={open} onOpenChange={setOpen}><PopoverTrigger asChild><Button size="sm" variant={mode === "date" ? "default":"outline"}><CalendarIcon/>{mode === "date" && date ? format(date,"dd MMM yyyy") : "Pick Date"}</Button></PopoverTrigger><PopoverContent className="w-auto p-0" align="start"><Calendar mode="single" selected={date} className="p-3 pointer-events-auto" onSelect={d=>{if(d){setDate(d);setMode("date");setOpen(false);setLimits({tracked:40,general:40});}}}/></PopoverContent></Popover><Button variant="ghost" size="icon" aria-label="Refresh event calendar" disabled={query.isFetching} onClick={()=>void query.refetch()}><RefreshCw className={query.isFetching ? "animate-spin":""}/></Button><span className="text-xs text-muted-foreground">{events.length} events{query.data ? ` · Checked ${new Date(query.data.fetchedAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST`:""}</span></div>
    {query.isPending && <p role="status" className="text-sm">Loading official events…</p>}
    {(query.isError || Boolean(query.data?.errors.length)) && <p className="text-sm text-muted-foreground">Some official sources are unavailable; the list may be incomplete. {query.data?.errors.join(" · ")}</p>}
    <div className="grid xl:grid-cols-2 gap-5">{groups.map(group=><section key={group.key}><h3 className="font-bold border-b-2 pb-2">{group.title} <span className="text-muted-foreground">({group.rows.length})</span></h3>{group.rows.slice(0,limits[group.key]).map(event=><div key={event.id} className="border-b py-3 text-sm space-y-1"><div className="flex flex-wrap gap-2 items-center"><time className="font-bold" dateTime={event.date}>{format(new Date(`${event.date}T12:00:00`),"dd MMM yyyy")}</time><span className="text-xs bg-secondary border px-2 py-0.5">{event.category}</span>{event.symbol && <StockLink symbol={event.symbol}/>}</div><a className="underline leading-relaxed break-words" href={event.url} target="_blank" rel="noopener noreferrer">{event.title} ↗</a><p className="text-xs text-muted-foreground">{event.source}</p></div>)}{!query.isPending && !group.rows.length && <p className="text-sm py-4 text-muted-foreground">No published events match this selection.</p>}{group.rows.length>limits[group.key] && <Button variant="outline" size="sm" className="mt-3" onClick={()=>setLimits(v=>({...v,[group.key]:v[group.key]+40}))}>Show more ({group.rows.length-limits[group.key]} remaining)</Button>}</section>)}</div><p className="text-xs text-muted-foreground">Published exchange events and RBI schedule; dates can change. Only explicitly dated events appear.</p><div className="flex flex-wrap gap-4 text-xs"><a className="underline" href="https://www.nseindia.com/companies-listing/corporate-filings-event-calendar" target="_blank" rel="noopener noreferrer">NSE calendar ↗</a><a className="underline" href="https://www.rbi.org.in/Scripts/FS_PressRelease.aspx?prid=62422" target="_blank" rel="noopener noreferrer">RBI MPC schedule ↗</a></div></section>;
}