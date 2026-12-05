import type { ArchivedArticle } from "./news-model";

export type IndustryPreference = "boost" | "hide";
export type IndustryPreferences = Record<string, IndustryPreference>;

export function toggleIndustry(preferences: IndustryPreferences, industry: string, mode: IndustryPreference): IndustryPreferences {
  const next = { ...preferences };
  if (next[industry] === mode) delete next[industry];
  else next[industry] = mode;
  return next;
}

export function prioritizeFeed(articles: ArchivedArticle[], preferences: IndustryPreferences): ArchivedArticle[] {
  const names = (a: ArchivedArticle) => a.enrichment?.sectors.map(s => s.name) ?? [];
  return articles.filter(a => !names(a).some(s => preferences[s] === "hide"))
    .map((article, index) => ({ article, index, boosted: names(article).some(s => preferences[s] === "boost") }))
    .sort((a, b) => Number(b.boosted) - Number(a.boosted) || a.index - b.index)
    .map(row => row.article);
}