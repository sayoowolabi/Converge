# Converge prototype: analytics dashboards and insights plan

Date: 2026-11-15 · Branch: `prototype` · Extends [PLAN.md](PLAN.md)

## 1. Goal

Add two dashboards to the clickable prototype, plus generated insights:

- **Organisers:** ticket sales, revenue, attendance and sales trends (FR 67).
- **Venue operators:** bookings, occupancy, event performance and bar sales (FR 68, FR 69).
- **Insights:** short sentences such as *"Events held on Thursdays with ticket prices between €10 and €15 generated 23% higher bar revenue per attendee than comparable Friday events"* (FR 71), plus a ticket-sales forecast with a likely range (FR 70).

The prototype stays front-end only (PLAN §1): no API, database or ML service. React Router remains the only runtime dependency, so the charts are hand-built SVG.

## 2. What "AI-assisted insights" means here (⚠ doc conflict)

The sources disagree:

| Source | What it says |
| --- | --- |
| **ADR 010** | Compute metrics in SQL, then send aggregated figures to an LLM API to word the insights. |
| **docs/ml-design.md** (later) and **requirements.md** (FR 71, WN 5, NFR 12, 11 Nov 2026) | No external LLM in the core system. Insights come from statistical detection (peaks, anomalies, segment comparisons) plus template-based text (Reiter & Dale 2000). Every sentence is traceable to a computed figure, and no insight is drawn from too few events. |

requirements.md §5.2 lists this as an open issue. CLAUDE.md says the later doc wins.

**The prototype follows ml-design.md: statistics plus templates, no LLM** (DECISIONS D-044). "AI-assisted" is shown as named, explainable methods. Each insight has a "How this was worked out" panel giving the method, the sample sizes and the confidence interval.

## 3. Data: synthetic history (D-045)

There's no real event history, so a **seeded, deterministic generator** builds about 10 months of past activity (January to mid-November 2026) at the three fictional venues. ml-design.md already plans this ("Data: synthetic generation"). The dashboards label it **"Synthetic demo data"** wherever insights appear.

| Generated | Detail |
| --- | --- |
| **Past events** (about 250) | Venue, organiser (the demo user's *Liberties Supper Society* plus fictional organisers), category, weekday, start time, ticket price, capacity, days on sale, a daily cumulative sales curve, tickets sold, checked in, no-shows, ticket revenue |
| **Ticket types** | Organiser events have *Early bird* and *Standard* types, so sell-through by type works (FR 67) |
| **Bar sales** | Per event, split into 15-minute intervals from doors (FR 69) |
| **Venue bookings** | Ticketed events plus private hires, with booking revenue (package price) for occupancy and revenue (FR 68) |

**Planted structure.** The generator builds in a few real patterns, so the detectors have something true to find:
- Thursday events priced €10–€15 have higher bar spend per head than comparable Friday events (the brief's example).
- Saturdays and longer on-sale periods sell better.
- Sunday events have fewer no-shows.
- Bar sales peak 45–75 minutes after doors.

The detectors **aren't told** about any of this. They test every weekday × price-band pairing, and the numbers in each sentence come from that computation. If the effect isn't there for the filter you've chosen, the insight doesn't appear.

**Live data joins the history.** Two new **upcoming, on-sale events** for the demo user are added to the main seed: *Advent Supper Club* (Thu 3 Dec) and *Midwinter Long Table* (Sat 19 Dec), both at The Lock Keeper's Room with Confirmed bookings, so they're also on What's on. Any event published in journey 2 and any ticket bought in the session also feeds the forecast panel.

## 4. Screens and routes

| Route | Screen | Tab |
| --- | --- | --- |
| `/organiser/analytics` | Organiser dashboard | Organiser nav: **Analytics** |
| `/venue/analytics` | Venue dashboard | Venue nav: **Analytics** |

Both use the same layout (dataviz rules: one filter row above everything it scopes, then a hero figure, stat tiles and charts, each with a table view):

```
[Period: Last 3 months | Last 6 months | 2026 so far]  [Venue: All | …]    ← one filter row
Hero figure + 3–4 stat tiles with change vs the previous period
Insights (top 3–5, ranked)  · "Synthetic demo data" · each with "How this was worked out"
Charts (each with a "Show table" toggle)
Tables
```

### Organiser dashboard (FR 67, FR 70, FR 71)
- **Stat tiles:** tickets sold (hero), ticket revenue, sell-through, attendance rate (checked in ÷ sold), each with change vs the previous period.
- **Tickets sold per week:** column chart, sales by purchase date.
- **Ticket revenue by month:** column chart.
- **Sell-through by ticket type:** thin meters (Early bird vs Standard).
- **On sale now: forecast** (FR 70). For each upcoming event: sold so far, projected final sales with a p10–p90 range, and a "tracking below similar events" flag. Selecting an event shows a **sales-pace chart**: its cumulative sales against the p10–p90 band and median of similar past events.
- **Past events table:** date, venue, sold/capacity with meter, attendance rate, revenue.

### Venue dashboard (FR 68, FR 69, FR 71)
- **Stat tiles:** occupancy (hero), bookings, booking revenue, bar revenue per attendee.
- **Occupancy by month:** booked evenings ÷ open evenings.
- **Revenue split:** tall segmented bar, bookings vs bar.
- **Bar sales by 15-minute interval from doors:** the average across events in scope, with the peak interval emphasised (FR 69).
- **Events at your venues table:** date, organiser, attendance, sell-through, bar revenue per attendee.

## 5. Insight engine (`src/analytics/insights.ts`)

| Detector | Method | Example output |
| --- | --- | --- |
| **Segment comparison** | Weekday × price band (organiser: sell-through and no-show rate; venue: bar revenue per attendee). Difference of means as a % with a **seeded bootstrap 95% CI** (2,000 resamples). Kept only if **each group has n ≥ 8** and the **Bonferroni-adjusted** interval excludes zero. | "Events held on Thursdays with ticket prices between €10 and €15 generated 23% higher bar revenue per attendee than comparable Friday events." |
| **Best event type** | Category sell-through vs the rest, same tests | "Food & drink events sold 91% of tickets, 14 points above your other events." |
| **Lead time** | ≥ 28 days on sale vs shorter, same tests | "Events on sale for 4 weeks or more sold 12 points more of their capacity." |
| **Bar peak** (FR 69) | Peak 15-minute interval of the mean profile vs the mean interval | "Bar sales peak 45–60 minutes after doors, 41% above an average 15 minutes." |
| **Occupancy gap** (venue) | Booked share by weekday | "Fridays are booked 82% of the time, Tuesdays 9%. Midweek is your spare capacity." |
| **Forecast flag** (FR 70) | Pace baseline (below) | "Midwinter Long Table is tracking 38% below similar events at this point." |

- **Ranking:** insights are ranked by effect size × confidence (ml-design.md), showing the top 3–5 (FR 71).
- **Minimum sample:** **8 events per group** (D-046). Requirements §5.2 leaves this number open, so it's a proposed value.
- **When nothing qualifies:** the panel says so ("Not enough events in this period to say anything reliable") rather than inventing an insight.

### Forecast (FR 70) is a pace baseline (D-047)
ml-design.md specifies a gradient-boosted quantile model, with a **pace baseline** to compare it against. The prototype implements the pace baseline only:
- Take similar past events (same organiser, then the same venue or category) that were on sale at least as long as this one.
- At the same days-before-event, work out what fraction of their final sales they'd reached.
- Projected final = sold ÷ median fraction. The range uses the 10th and 90th percentile fractions, capped at capacity.

The panel names the method, so it can't be mistaken for the ML model.

## 6. Charts and accessibility (dataviz rules)

- **Palette** (validated with the dataviz validator against white `#ffffff`):

  | Role | Colour |
  | --- | --- |
  | Series 1 | brand green `#1b7f5e` |
  | Series 2 | orange `#d65a24` |
  | De-emphasis | grey `#c9cbc3` |

  The protan ΔE is 6.8, in the warning band, so **two-series charts always have a legend plus direct labels**. The original brand green `#2e6b56` failed the chroma floor (D-048).
- **Marks:** bars at most 24px wide with 4px rounded tops, 2px lines, hairline solid grid.
- **Labels and colour:** text uses text colours, never series colours.
- **One axis:** no dual axes.
- **Hover:** each bar shows a tooltip on hover and keyboard focus; the pace chart has a crosshair.
- **Table view:** every chart has a "Show table" toggle, so values never depend on the tooltip (WCAG 1.1.1, 1.4.1).
- **Charts are drawn by:** small components (`ColumnChart`, `PaceChart`, `SegmentBar`, `Meter`, `StatTile`).
- **Responsive:** charts are responsive SVG (viewBox), working down to 360px.
- **Dark mode:** not applicable, because the app has no dark theme (out of scope).

## 7. Tests

`e2e/analytics.spec.ts`:
- Both dashboards render with the filters.
- The Thursday vs Friday bar-spend insight appears for All venues / 2026 so far, with n and CI in its "How this was worked out" panel.
- Changing the period re-scopes every figure.
- A forecast flag appears for the under-selling event.
- "Show table" reveals the data.
- axe WCAG 2.1 AA scans at 360px and 1280px.

Existing tests are updated where the two new seeded events change counts.

## 8. Out of scope

| Item | Why |
| --- | --- |
| CSV upload of bar sales (FR 69, Could) | The bar data is pre-generated. Parsing an upload is a natural next step. |
| Real gradient-boosted forecast and `ml.model_runs` | Needs the Python ML service (ADR / ml-design). |
| Storing insights in `analytics.ai_insights` | No database. |
| Engagement metrics (views, saves, community activity, ratings) in FR 67 | No synthetic history for them. Session interactions are counted in the profile menu (FR 42). |
| Exporting reports | Not requested. |
