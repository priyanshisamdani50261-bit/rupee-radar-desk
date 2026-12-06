<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->
- Desk app code lives in src/desk (data/rules in data.ts, speech in speech.ts); single-route dashboard with in-page tabs because it is an app, not a content site.
- Stock research uses a public dynamic stock route with four in-page tabs; stock links share one symbol resolver to keep navigation consistent.
- Fetch RSS server-side from fixed publisher URLs and parse into plain-text articles; report blocked sources independently without a public proxy.
- Private portfolio and note operations derive ownership from verified server middleware and use owner-only database policies; never accept an owner ID from the browser.
- All Gemini consumers share one browser-safe endpoint configuration; keep private keys inside server handlers so model upgrades stay consistent without exposing credentials.
- Market intelligence uses cached read-only server functions with official exchange filings and dated reports; parse percentages and traded notional deterministically, never infer missing institutional categories or treat news publication dates as event dates.
- Industry preferences use one exclusive Boost/Hide state per sector and a stable feed-ranking helper so hiding always wins over boosting.
