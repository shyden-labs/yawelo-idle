# Cloudflare Workers Free plan: the limits that bind the sync Worker

Story #1223, acceptance criterion 1. The game's server runs on Cloudflare's Workers Free plan at launch: Workers Paid is not approved (Shyden, 2026-12-07: _"the only thing i didn't approve is workers paid. this should still be on the free plan"_). This page records the Free plan's limits that the sync Worker (`apps/sync-worker`) must fit, quoted word for word from Cloudflare's own documentation.

**Read:** 2026-12-27 10:17 WIB, each page fetched from `developers.cloudflare.com` (HTTP 200) and every quote below matched against the fetched text. A first reading on 2026-12-26 is on #1223; nothing changed between the two.

**Not yet measured:** criterion 2 (server replay's CPU per ranked batch, on dev, from Cloudflare's metrics) waits until server replay is built (ranked milestone, epic #9). Until then the design spec's statement that replay needs more than 10 ms per request is unmeasured.

## Sources

| Key | Page                                                                |
| --- | ------------------------------------------------------------------- |
| W   | https://developers.cloudflare.com/workers/platform/limits/          |
| P   | https://developers.cloudflare.com/workers/platform/pricing/         |
| D   | https://developers.cloudflare.com/d1/platform/limits/               |
| DP  | https://developers.cloudflare.com/d1/platform/pricing/              |
| O   | https://developers.cloudflare.com/durable-objects/platform/limits/  |
| OP  | https://developers.cloudflare.com/durable-objects/platform/pricing/ |

## Workers

| Limit                     | Free plan, quoted                                                                                              | Source |
| ------------------------- | -------------------------------------------------------------------------------------------------------------- | ------ |
| CPU time per HTTP request | "CPU time per HTTP request \| 10 ms"                                                                           | W      |
| CPU time per Cron Trigger | "CPU time per Cron Trigger \| 10 ms"                                                                           | W      |
| Requests per day          | "Accounts on the Workers Free plan have a daily request limit of 100,000 requests, resetting at midnight UTC." | W      |
| Subrequests               | "Subrequests per invocation \| 50"; "Subrequests to internal services \| 1,000"                                | W      |
| Memory                    | "Memory \| 128 MB"                                                                                             | W      |
| Worker size               | "Worker size (uncompressed) \| 64 MiB"; "There is no compressed size limit."                                   | W      |
| Variables                 | "Variables per Worker (secrets + text) \| 64"                                                                  | W      |
| Cron Triggers             | "Number of Cron Triggers per account": "5"                                                                     | W      |
| Startup time              | "Worker startup time \| 1 second"                                                                              | W      |

Over the limits: "When a Worker exceeds its CPU time limit, Cloudflare returns Error 1102"; over the daily requests, Error 1027 (W).

## D1

| Limit                  | Free plan, quoted                           | Source |
| ---------------------- | ------------------------------------------- | ------ |
| Databases per account  | "Free: 10"                                  | D      |
| Size per database      | "500 MB (Free)"                             | D      |
| Storage per account    | "5 GB (Free)"                               | D      |
| Queries per invocation | "1,000 (Free)"                              | D      |
| Bound parameters       | "Maximum bound parameters per query \| 100" | D      |
| SQL statement length   | "100,000 bytes (100 KB)"                    | D      |
| Row size               | "2,000,000 bytes (2 MB)"                    | D      |
| Query duration         | "Maximum SQL query duration \| 30 seconds"  | D      |
| Rows read              | "Rows read \| 5 million / day"              | DP     |
| Rows written           | "Rows written \| 100,000 / day"             | DP     |

Over a daily limit: "D1 API will return errors to your client indicating that your daily limits have been exceeded" (DP).

## Durable Objects

| Limit               | Free plan, quoted                                                                    | Source |
| ------------------- | ------------------------------------------------------------------------------------ | ------ |
| Storage backend     | Workers Free plan: "Only Durable Objects with SQLite storage backend are available." | O      |
| Classes per account | "100 (Free)"                                                                         | O      |
| Storage per account | "5GB (Free)"                                                                         | O      |
| Requests            | "Requests \| 100,000 / day"                                                          | OP     |
| Duration            | "13,000 GB-s / day"                                                                  | OP     |
| Reset               | "Daily free limits reset at 00:00 UTC."                                              | OP     |

**Storage per object, unsettled:** the limits table gives "Storage per Durable Object \| 10 GB" with the footnote "Accounts on the Workers Free plan are limited to 5 GB total Durable Objects storage", while the same page's FAQ says "(10 GB on Workers Paid, or 1 GB on the Free plan)" (O). Until Cloudflare settles it, any design counts 1 GB per object, the lower figure.

## What this binds

- **Server replay** (spec §6.7): every replay request must finish inside 10 ms of CPU. Criterion 3 of #1223 chooses a design that fits with stated headroom; criterion 2 measures it.
- **Daily volume:** 100,000 Worker requests, 100,000 D1 rows written and 5 million D1 rows read per day, all resetting at 00:00 UTC, are shared by every player.
- **Cron Triggers:** 5 per account, shared by every Worker on the account (`scripts/worker-schedules.ts` lists the crons each config states).
