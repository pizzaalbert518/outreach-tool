# Builders Lab Outreach Tool (v1)

Standalone outreach pipeline built in `.cursor`:

1. Web search (free, DuckDuckGo HTML)
2. Lead research (website + contact email extraction)
3. Personalized Dutch email drafting
4. Gmail sending using existing OAuth credentials
5. Run reports for validation

## Important behavior

- Sends only to test inbox for now: `pizzaalbert518@gmail.com`
- Includes the intended company email in each email body
- Max 3 emails per test run (to reduce spam risk)
- Attachments are disabled
- Reads Gmail credentials from existing env files (including `workspace/business-factory/.env`)

## Commands

```bash
npm run test:dry
npm run test:live
```

Or directly:

```bash
node src/cli.js run --limit 3
node src/cli.js run --limit 3 --send
```

## Output reports

After each run, a report folder is written under:

`reports/<timestamp>/`

With:

- `summary.json`
- `summary.txt`
- `leads.json`
- `results.json`
