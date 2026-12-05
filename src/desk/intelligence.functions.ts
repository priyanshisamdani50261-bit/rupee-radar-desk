import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { derivativeTotals, exchangeDate, filterEvents, normalizeEvents, numeric, officialUrl, parseOwnershipXml, type Flow, type Ownership } from "./intelligence-model";
import { istDate } from "./news-model";

export const getInstitutionalFlows = createServerFn({method:"GET"}).handler(async () => {
  const { cachedRead, exchangeJson, fetchOfficial } = await import("./intelligence.server");
  return cachedRead("flows", 15 * 60000, async () => {
    const url = "https://www.nseindia.com/market-data/fii-dii";
    let flows: Flow[] = ["Cash","Index F&O","Stock F&O"].map(segment => ({segment:segment as Flow['segment'],date:"",fii:null,dii:null,url,basis:"Report unavailable"}));
    try {
      const rows = await exchangeJson("fiidiiTradeReact");
      const dates = rows.map(row => exchangeDate(row['date'])).filter(Boolean).sort(); const date = dates.at(-1) ?? "";
      const latest = rows.filter(row => exchangeDate(row['date']) === date);
      flows[0] = {segment:"Cash",date,fii:numeric(latest.find(row => /FII|FPI/.test(String(row['category'])))?.['netValue']),dii:numeric(latest.find(row => row['category'] === "DII")?.['netValue']),url,basis:"NSE provisional net purchases / sales · ₹ Cr"};
      const originalDate = String(latest[0]?.['date'] ?? "");
      if (/^\d{2}-[A-Za-z]{3}-\d{4}$/.test(originalDate)) {
        const reportUrl = `https://nsearchives.nseindia.in/content/fo/fii_stats_${originalDate}.xls`;
        try {
          const response = await fetchOfficial(reportUrl);
          const {read,utils} = await import("@e965/xlsx");
          const workbook = read(await response.arrayBuffer(),{type:"array"}); const name = workbook.SheetNames[0]; const sheet = name ? workbook.Sheets[name] : undefined;
          if (sheet) {
            const totals = derivativeTotals(utils.sheet_to_json<unknown[]>(sheet,{header:1}));
            const basis = "FII traded notional net · futures + options; not cash flow. DII ₹ Cr not published in this report.";
            flows[1] = {segment:"Index F&O",date,fii:totals.index,dii:null,url:reportUrl,basis};
            flows[2] = {segment:"Stock F&O",date,fii:totals.stock,dii:null,url:reportUrl,basis};
          }
        } catch { /* retain cash even when derivatives archive is blocked */ }
      }
    } catch { /* an honest empty report rather than fabricated flows */ }
    return {flows,fetchedAt:new Date().toISOString()};
  });
});

export const getOwnership = createServerFn({method:"GET"}).inputValidator(z.object({symbol:z.string().regex(/^[A-Za-z0-9&.\-]{1,32}$/)})).handler(async ({data}): Promise<Ownership> => {
  const {cachedRead,exchangeJson,fetchOfficial} = await import("./intelligence.server");
  const symbol = data.symbol.toUpperCase().replace(/\.(NS|BO)$/,""), fallback = `https://www.nseindia.com/companies-listing/corporate-filings-shareholding-pattern?symbol=${encodeURIComponent(symbol)}`;
  return cachedRead(`ownership:${symbol}`,6*3600000,async () => {
    let result: Ownership = {symbol,date:"",promoter:null,fii:null,dii:null,pledged:null,url:fallback,status:"Exchange report unavailable"};
    try {
      const rows = await exchangeJson(`corporate-share-holdings-master?index=equities&symbol=${encodeURIComponent(symbol)}`);
      const row = rows.filter(r => r['symbol'] === symbol).sort((a,b) => exchangeDate(b['date']).localeCompare(exchangeDate(a['date'])))[0];
      if (!row) return result;
      const url = officialUrl(row['xbrl'],fallback);
      result = {...result,date:exchangeDate(row['date']),promoter:numeric(row['pr_and_prgrp']),url,status:"NSE filing · some fields unavailable"};
      if (url !== fallback) {
        try {
          const xml = await (await fetchOfficial(url)).text();
          if (xml.length <= 4000000) {
            const parsed = parseOwnershipXml(xml);
            result = {...result,...parsed,promoter:parsed.promoter ?? result.promoter};
            result.status = [result.fii,result.dii,result.promoter,result.pledged].every(v => v !== null) ? "NSE filing" : "NSE filing · some fields unavailable";
          }
        } catch { /* preserve the promoter percentage when the filing download fails */ }
      }
    } catch { /* keep official verification accessible */ }
    return result;
  });
});

export const getMarketEvents = createServerFn({method:"GET"}).handler(async () => {
  const {cachedRead,exchangeJson,fetchOfficial} = await import("./intelligence.server");
  return cachedRead("events",15*60000,async () => {
    const sources = [
      {path:"event-calendar",name:"NSE Calendar",url:"https://www.nseindia.com/companies-listing/corporate-filings-event-calendar"},
      {path:"corporates-corporateActions?index=equities",name:"NSE Corporate Actions",url:"https://www.nseindia.com/companies-listing/corporate-filings-actions"},
      {path:"corporate-board-meetings?index=equities",name:"NSE Board Meetings",url:"https://www.nseindia.com/companies-listing/corporate-filings-board-meetings"},
    ];
    const reports = await Promise.all(sources.map(async source => {
      try { return {events:normalizeEvents(await exchangeJson(source.path),source.name,source.url),error:""}; }
      catch { return {events:[],error:`${source.name} unavailable`}; }
    }));
    const events = reports.flatMap(r => r.events);
    const rbiUrl = "https://www.rbi.org.in/Scripts/FS_PressRelease.aspx?prid=62422";
    try {
      const html = await (await fetchOfficial(rbiUrl)).text();
      const text = html.replace(/<[^>]+>/g," ").replace(/&nbsp;/g," ").replace(/\s+/g," ");
      for (const match of text.matchAll(/(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),?\s+(\d{1,2})\s+and\s+(\d{1,2}),?\s+(\d{4})/g)) {
        const month = ["January","February","March","April","May","June","July","August","September","October","November","December"].indexOf(match[1] ?? "")+1;
        for (const day of [match[2],match[3],match[4]]) {
          const date = `${match[5]}-${String(month).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
          events.push({id:`rbi:${date}`,symbol:"",title:day === match[4] ? "RBI MPC · Scheduled final meeting day" : "RBI Monetary Policy Committee meeting",date,category:"Macro",source:"RBI",url:rbiUrl});
        }
      }
    } catch { reports.push({events:[],error:"RBI schedule unavailable"}); }
    return {events:filterEvents(events,istDate()),errors:reports.flatMap(r => r.error ? [r.error] : []),fetchedAt:new Date().toISOString()};
  });
});