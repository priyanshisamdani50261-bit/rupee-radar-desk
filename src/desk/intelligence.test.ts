import { describe, expect, it } from "vitest";
import { derivativeTotals, filterEvents, normalizeEvents, numeric, officialUrl, parseOwnershipXml } from "./intelligence-model";
import { prioritizeFeed, toggleIndustry } from "./feed-preferences";
import type { ArchivedArticle } from "./news-model";

const article = (id:string,sectors:string[]):ArchivedArticle => ({id,title:id,summary:"",source:"NSE",link:"https://www.nseindia.com/",published_at:"2026-12-05T00:00:00Z",enrichment:{en:{headline:id,tldr:["a","b","c"]},hi:{headline:id,tldr:["a","b","c"]},hinglish:{headline:id,tldr:["a","b","c"]},tag:"Watch",sectors:sectors.map(name=>({name,impact:"Neutral"})),stocks:[],terms:[]}});
describe("Industry preferences",()=>{
  it("Boost puts that industry first without reordering other stories",()=>expect(prioritizeFeed([article("auto",["Auto"]),article("bank",["Banking"]),article("it",["IT"])],{Banking:"boost"}).map(a=>a.id)).toEqual(["bank","auto","it"]));
  it("Hide removes the industry's stories even when another sector is boosted",()=>expect(prioritizeFeed([article("mixed",["IT","Banking"]),article("auto",["Auto"])],{IT:"hide",Banking:"boost"}).map(a=>a.id)).toEqual(["auto"]));
  it("Boost and Hide are mutually exclusive",()=>expect(toggleIndustry({Banking:"boost"},"Banking","hide")).toEqual({Banking:"hide"}));
  it("Clicking the active pill restores neutral",()=>expect(toggleIndustry({Banking:"boost"},"Banking","boost")).toEqual({}));
});
describe("Official institutional reports",()=>{
  it("does not turn missing figures into zero",()=>{expect(numeric("")).toBe(null);expect(numeric(null)).toBe(null);expect(numeric("0")).toBe(0);});
  it("extracts DCXINDIA filing ratios as percentages, including explicit zero pledging",()=>{
    const fact=(context:string,value:string)=>`<shp:ShareholdingAsAPercentageOfTotalNumberOfShares contextRef="${context}">${value}</shp:ShareholdingAsAPercentageOfTotalNumberOfShares>`;
    const xml=`<xbrli:xbrl xmlns:xbrli="http://www.xbrl.org/2003/instance" xmlns:shp="http://www.bseindia.com/shp">${fact("ShareholdingOfPromoterAndPromoterGroup_ContextI","0.5216")}${fact("InstitutionsDomestic_ContextI","0.0275")}${fact("InstitutionsForeignPortfolioInvestorCategoryOne_ContextI","0.0141")}${fact("InstitutionsForeignPortfolioInvestorCategoryTwo_ContextI","0.0011")}<shp:WhetherAnySharesHeldByPromotersAreEncumberedUnderPledged contextRef="MainI">false</shp:WhetherAnySharesHeldByPromotersAreEncumberedUnderPledged></xbrli:xbrl>`;
    expect(parseOwnershipXml(xml)).toEqual({promoter:52.16,dii:2.75,fii:1.52,pledged:0});
  });
  it("leaves unknown pledging and institution figures null",()=>expect(parseOwnershipXml("<xbrl/>")).toEqual({promoter:null,dii:null,fii:null,pledged:null}));
  it("adds only index and stock totals, not constituent rows or contract counts",()=>expect(derivativeTotals([["INDEX FUTURES",20558,"3764.63",15250,"2732.50"],["NIFTY FUTURES",7101,"1192.65",6570,"1102.92"],["INDEX OPTIONS",9770284,"1642864.15",9810832,"1649749.56"],["STOCK FUTURES",259797,"18511.00",252380,"17436.30"],["STOCK OPTIONS",259779,"19885.24",267393,"20380.15"]])).toEqual({index:-5853.28,stock:579.79}));
  it("refuses a publisher supplied nonofficial verification URL",()=>expect(officialUrl("https://example.com/report","https://www.nseindia.com/")).toBe("https://www.nseindia.com/"));
});
describe("Dated calendar",()=>{
  const events=normalizeEvents([{symbol:"TATASTEEL",comp:"Tata Steel",subject:"Dividend",exDate:"08-Dec-2026",recDate:"09-Dec-2026"},{symbol:"DCXINDIA",company:"DCX",purpose:"Financial Results",date:"07-Dec-2026"}],"NSE","https://www.nseindia.com/");
  it("uses actual event dates, separates record dates, and orders chronologically",()=>expect(filterEvents(events,"2026-12-05").map(e=>[e.symbol,e.date,e.category])).toEqual([["DCXINDIA","2026-12-07","Results"],["TATASTEEL","2026-12-08","Dividend"],["TATASTEEL","2026-12-09","Record Date"]]));
  it("Pick Date returns only the exact selected day",()=>expect(filterEvents(events,"2026-12-05","2026-12-09").map(e=>e.category)).toEqual(["Record Date"]));
  it("All Upcoming excludes past dates",()=>expect(filterEvents(events,"2026-12-09").map(e=>e.date)).toEqual(["2026-12-09"]));
  it("never substitutes a source publication date for missing event dates",()=>expect(normalizeEvents([{symbol:"DCXINDIA",purpose:"Results",published_at:"2026-12-05"}],"NSE","https://www.nseindia.com/")).toEqual([]));
});