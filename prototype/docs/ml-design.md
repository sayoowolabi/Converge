# Converge — ML and Recommendation Design

Companion to *Database design (ERD)* and *Spatial schema design*. Covers FR18 (venue recommendations), FR31–32 (personalised events, cold start) and FR45–48 (analytics and insights).

## Decision
All "intelligent" features are built and trained inside Converge. **No external LLM API is part of the core system.**
- Lecturer guidance: an ML component should be part of the system logic. A wrapper around an external AI API shows little technical complexity.
- The proposal already commits to a hybrid recommender, a cold-start approach (Ifada et al. 2020) and an evaluation against simpler ranking methods. You can only evaluate and justify a model you built yourself.
- GDPR (NFR9): interaction data and bar sales stay on our own infrastructure and are not sent to a third-party model provider.
- Cost and reproducibility: results don't depend on a paid API whose model can change between test runs.
- Wording change: "AI tools" and "AI-assisted" in the requirements and dissertation become named methods (see *Requirement updates*).

## Components at a glance
| Component | Requirement | Method | Trained on |
|---|---|---|---|
| Event recommender | FR31, FR32 | Weighted hybrid: content-based + feature-based matrix factorisation + geographic decay + popularity | `user_event_interactions`, `user_interests`, event metadata |
| Venue recommender | FR18 | Hard constraint filter, then a logistic-regression ranker with explanations | `venue_interactions`, `booking_requests`, venue attributes |
| Sales forecasting | FR45, FR48 | Gradient-boosted regression with quantile intervals, compared against a pace baseline | Past events' daily sales curves |
| Insights | FR47, FR48 | Statistical detection (peaks, anomalies, segment comparisons) + template-based text generation | `bar_sales`, orders, forecasts |

## 1. Event recommender (FR31, FR32)

### Pipeline
1. **Candidate generation (SQL, at request time).** Published events with `starts_at` in the next 60 days and `ST_DWithin(location, request_point, R)`. R is the user's chosen radius, or 25 km by default. Events the user already has tickets for, past events and blocked organisers are excluded. The query uses the existing partial GiST `(location, starts_at)` index. Cap at about 500 candidates.
2. **Scoring.** Four component scores, each normalised to [0, 1].
3. **Blending.** A weighted sum, with cold-start weighting.
4. **Re-ranking (optional).** Maximal Marginal Relevance on category, so the top 10 isn't all one genre.
5. **Explanation.** Return the strongest component as a reason ("Because you like Comedy", "Popular near you", "12 min from you").

### Component scores
- **CB, content-based.**
  - Event vector: TF-IDF over title, description and tags, concatenated with one-hot category and price band.
  - User profile: a weighted mean of the vectors of events the user interacted with, plus vectors for their declared `user_interests`.
  - Score: cosine similarity between the two.
  - Works for brand-new events (item cold start).
- **CF, collaborative filtering.**
  - Feature-based matrix factorisation in the style of LightFM (Kula 2015), trained with the BPR ranking loss (Rendle et al. 2009).
  - Items are represented by their **features**: category, organiser, venue, area, price band, day-of-week / time band and tags. Users are represented by their ID plus declared interests.
  - Why not plain matrix factorisation: events are short-lived. By the time anyone has interacted with a new event, it is nearly over. Feature embeddings let a new event inherit what the model learned about its organiser, venue and category. This is the main technical challenge of EBSN recommendation (Macedo et al. 2015).
  - Implementation: PyTorch, about 150 lines. Writing it yourself shows more than calling a library. LightFM is a reference implementation to check your results against.
- **GEO, geographic decay.** `geo = (1 + d / d0)^(-β)`, where d is the distance from the request point.
  - This is the power law already chosen in the spatial design (Ye et al. 2011).
  - Fit β and d0 to the distribution of distances to events users actually bought tickets for. Don't hand-pick them.
- **POP, popularity.** Time-decayed interaction velocity over the last 7 days, from `mv_event_popularity`, with sold-out events down-weighted. This is the cold-start signal (Ifada et al. 2020).

### Blend with cold-start weighting
```
a(n)  = n / (n + k)          n = the user's interaction count, k ≈ 10
score = a(n)·(w_cf·CF + w_cb·CB) + (1 − a(n))·(w_p·POP + w_cbi·CB_interests) + w_g·GEO
```
- A brand-new user (n = 0) gets popular, nearby events that match their declared interests (FR32).
- As activity builds up, personalisation takes over smoothly. There's no hard switch.
- The weights `w_*` and k are tuned by grid search on validation NDCG@10 and stored in `ml.model_runs.params`. They are not hand-set.
- This is a *weighted* hybrid in Burke's (2002) taxonomy. Name it as such in the dissertation.

### Interaction weights (implicit feedback)
view 1 · save 3 · share 3 · community post 3 · purchase 5 · attend (checked in) 5. Use them as confidence weights (Hu et al. 2008) and for sampling positive examples in BPR.

### Serving
- **Hourly batch job (Python):** computes CF and CB scores for active users × upcoming events and writes them to `ml.user_event_scores`.
- **Request (Express + SQL):** candidate query → join the stored scores → compute GEO from the request point, read POP from the materialised view → blend in SQL → top k.
  - GEO is computed per request and never stored, which keeps the *no stored user coordinates* rule from the spatial design.
  - With no stored scores (new user, job not run yet) the blend falls back to POP + GEO + CB_interests.
  - This keeps responses well inside NFR1 (< 3 s). The Python service is never on the request path.

## 2. Venue recommender (FR18)
The organiser's search gives the context: date/time slot, expected guests, required and nice-to-have facilities, target point or area, budget.

1. **Hard filters (SQL):**
   - The slot is inside `venue_availability`.
   - No overlapping approved booking (the same EXCLUDE logic as FR10).
   - Enough capacity.
   - Every *required* facility is present.
2. **Features per candidate:**
   - capacity fit: penalise half-empty rooms (ideal fill 60–90%)
   - nice-to-have facility coverage (Jaccard)
   - distance to the target point
   - `nearest_stop_m`: public-transport access was the top venue criterion in both interviews
   - estimated cost vs budget, computed from `venue_packages.model`
   - average event rating at the venue
   - venue responsiveness (median time to decide a booking request)
   - a collaborative signal: share of similar organisers (same event categories) who shortlisted or booked this venue
3. **Ranker:** logistic regression predicting P(booked | viewed or shortlisted), trained on `venue_interactions`.
   - Use hand-set weights until enough data exists, then switch to the learned weights. Both are recorded in `ml.model_runs`.
   - Why logistic regression: little data, so a simple model won't overfit. The coefficients also give per-feature explanations ("Strong match: 3 min from Luas, fits 120 guests").
   - The explanations also help FR17 (side-by-side comparison).

## 3. Analytics and insights (FR45–FR48)
- **Peak-time detection (FR47):**
  - Bin `bar_sales` into 15-minute buckets relative to event start (`date_bin`).
  - Find the peak window and its share of revenue.
  - Compare against the venue's baseline for similar events.
- **Ticket-sales forecasting:**
  - Predicts an event's final sales from the sales so far.
  - Features: days to event, cumulative sold fraction, category, price, capacity, organiser's history, weekday.
  - Model: scikit-learn `HistGradientBoostingRegressor` with quantile loss (10th/50th/90th percentile), which gives a range as well as a point estimate.
  - Baseline: a "pace" projection using the average sales-curve shape of similar past events.
  - Report MAE and MAPE for both on held-out events.
- **Anomaly flags:** actual sales outside the forecast interval → "tracking 35% below similar events".
- **Best-performing event types:** compare segments (category × weekday × price band) on sell-through and revenue per attendee.
  - Require a minimum sample size and show confidence intervals, so the system doesn't make claims from three events.
- **Text generation:**
  - Each insight type has templates with slots ("Bar sales peaked between {start} and {end}, {pct}% above your average"). This is classic template-based NLG (Reiter & Dale 2000).
  - Insights are ranked by effect size × confidence; show the top 3–5.
  - Stored in `analytics.ai_insights`: `content` holds the numbers and the rendered text, `model` holds the method and version (e.g. `forecast-gbr-v1`).
  - Every sentence is traceable to a computed figure, so no generated figure can be wrong.

## Architecture
- **`converge-ml` service:** Python 3.12, FastAPI, scikit-learn, PyTorch, pandas. Runs as a separate container next to the Express API. Its endpoints are internal only: `/train/events`, `/train/venues`, `/forecast/run`, `/insights/run`. A scheduler calls them (hourly scores, nightly retraining).
- **Database access:**
  - A dedicated Postgres role with read-only access to the source tables, and write access only to the `ml` schema and `analytics.ai_insights`.
  - This keeps the module separation (NFR22) and limits the damage a bug can do.
- **Service-oriented split:** Express (the transactional core) and the ML service (batch intelligence) share the database, not code. This mirrors the separation of concerns praised in the eCampus SOA review in proposal Appendix A.
- **Reproducibility:** fixed random seeds. Every training run records its parameters, data cut-off and metrics in `ml.model_runs`. Only one run per model kind is active at a time.
- **Testing (NFR23):** unit tests for the scoring functions (geo decay, a(n), capacity fit), the hard filters and the template rendering. A regression test fails if NDCG@10 on the fixed synthetic test set drops below the last accepted run.

## Schema additions
```sql
CREATE SCHEMA ml;

CREATE TYPE ml.model_kind AS ENUM ('event_recs', 'venue_ranker', 'sales_forecast');

CREATE TABLE ml.model_runs (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind         ml.model_kind NOT NULL,
  version      text NOT NULL,             -- e.g. 'hybrid-v3'
  params       jsonb NOT NULL,            -- weights, β, d0, k, hyperparameters
  metrics      jsonb,                     -- NDCG@10, MAE, ...
  data_cutoff  timestamptz NOT NULL,
  trained_at   timestamptz NOT NULL DEFAULT now(),
  is_active    boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX one_active_run_per_kind ON ml.model_runs (kind) WHERE is_active;

CREATE TABLE ml.user_event_scores (
  user_id   uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  event_id  uuid REFERENCES events.events(id) ON DELETE CASCADE,
  run_id    uuid NOT NULL REFERENCES ml.model_runs(id),
  cf_score  real NOT NULL,
  cb_score  real NOT NULL,
  PRIMARY KEY (user_id, event_id)
);

CREATE TABLE analytics.sales_forecasts (
  event_id        uuid REFERENCES events.events(id) ON DELETE CASCADE,
  as_of           date NOT NULL,
  run_id          uuid NOT NULL REFERENCES ml.model_runs(id),
  predicted_total int NOT NULL,
  lower_p10       int NOT NULL,
  upper_p90       int NOT NULL,
  PRIMARY KEY (event_id, as_of)
);
```
- `users.settings.personalisation_enabled` (default true). When it is false, the user gets POP + GEO only and their interactions are left out of training (GDPR Art. 21 right to object to profiling).
- Account anonymisation (FR5) deletes the user's rows in `ml.user_event_scores` and removes their interactions from the next training run.

## Data: synthetic generation (main risk)
There will be no real interaction history before submission, so the models are trained and evaluated on generated data. State this openly in the dissertation.

### Generator (`converge-ml/sim`)
- **Users:** about 2,000. Each has:
  - a home area, weighted towards Dublin like the spatial benchmark
  - a category preference vector
  - a distance tolerance
  - a budget
  - an "attends alone" flag
  
  Calibrate these distributions with the **Converge attendee survey** (category interests, how far people travel, price sensitivity, going alone).
- **Organisers:** have category specialities and loyal followings. **Venues:** use the existing benchmark venues.
- **Interactions:** a choice model. P(user engages with event) ∝ preference match × distance decay × popularity × price fit × organiser loyalty + noise. Then a funnel: view → save → purchase → attend.

### Avoiding circularity
A model can score well just by re-learning the generator's own formula.
- The generator includes structure the model is never told about: organiser loyalty, friend groups who attend together, and seasonal effects.
- Report results honestly as "performance on simulated behaviour".
- Back them up with the small real user study below.

## Evaluation
- **Temporal split:** train on events before date T, test on events after T. Every test event is new to the model, which is how the system is used in practice.
- **Metrics:**
  - Precision@10, Recall@10, NDCG@10 (Järvelin & Kekäläinen 2002), catalogue coverage
  - reported separately for **new users** (≤ 3 interactions) and **active users**, which tests FR32 directly
- **Baselines:** random, popularity, nearest-first, popularity + distance, CB only, CF only. Strong simple baselines are essential: Dacrema et al. (2019) found that many published neural recommenders did not beat well-tuned simple methods.
- **Ablation:** the full hybrid minus each component in turn, showing what GEO, CF, CB and POP each add.
- **Venue ranker:** Mean Reciprocal Rank and Hit@5 of the venue actually booked among the filtered candidates, compared against "sort by distance" and "sort by price".
- **Forecasting:** MAE and MAPE at 30, 14 and 7 days out, compared with the pace baseline.
- **User study (usability testing):** participants set interests, then rate the relevance of two blind, interleaved top-10 lists (hybrid vs popularity + distance). A small n, but it is real evidence.
- These results are what proposal deliverable 8 promised ("evaluation of the recommendation system against simpler search and ranking methods").

## Increments
| When | Work |
|---|---|
| **Now (core increments)** | Log `user_event_interactions` and `venue_interactions` from the first UI that shows events or venues. This costs nothing and can't be added after the fact. |
| After interim | Popularity view + POP/GEO ranking: a working FR32 early |
| Next | Synthetic generator + evaluation harness + baselines |
| Next | CB + blend + explanations (already a hybrid if time runs short) |
| Next | Feature-based MF (CF), ablation study |
| Then | Venue ranker (FR18) |
| Then | Forecasting + insights (FR48) |

Fallback: if CF slips, CB + GEO + POP with learned blend weights is still a defensible hybrid, and the evaluation harness works unchanged.

## Requirement updates
- **FR18:** The system ranks candidate venues for an organiser's search using a learned scoring model (capacity fit, facilities, distance, public-transport access, cost, ratings, similar organisers' choices) and explains each match.
- **FR31:** The system recommends events using a weighted hybrid of content-based filtering, feature-based matrix factorisation, geographic distance decay and popularity.
- **FR32:** Users with little activity history receive popularity- and location-weighted recommendations matching their declared interests. Personalisation increases with activity.
- **FR48:** The system generates insights from statistical analysis and ML forecasting (sales peaks, forecast ticket sales with ranges, under-performing events, best-performing event types), presented as plain-language summaries.
- **New NFR:** Recommendation results are served from precomputed scores within NFR1's 3-second limit. Model training is reproducible (fixed seeds, logged parameters and metrics).
- **New NFR:** Users can turn off personalised recommendations. Their interactions are then excluded from training.

## Optional LLM use (not core)
If time remains, a summary of a long community thread is a reasonable optional extra. It must stay optional, behind a feature flag, and must not count as the project's AI component. No recommendation, forecast or insight figure depends on it.

## Sources
- Burke, R. (2002) Hybrid Recommender Systems: Survey and Experiments. *User Modeling and User-Adapted Interaction* 12(4), 331–370.
- Dacrema, M.F., Cremonesi, P., Jannach, D. (2019) Are We Really Making Much Progress? A Worrying Analysis of Recent Neural Recommendation Approaches. RecSys '19. doi:10.1145/3298689.3347058
- Hu, Y., Koren, Y., Volinsky, C. (2008) Collaborative Filtering for Implicit Feedback Datasets. ICDM '08. doi:10.1109/ICDM.2008.22
- Ifada, N., Ummamah, Sophan, M.K. (2020) Hybrid popularity model for solving cold-start problem in recommendation system. SIET '20. doi:10.1145/3427423.3427425 (already in the proposal)
- Järvelin, K., Kekäläinen, J. (2002) Cumulated Gain-Based Evaluation of IR Techniques. *ACM TOIS* 20(4), 422–446.
- Kula, M. (2015) Metadata Embeddings for User and Item Cold-start Recommendations. CBRecSys workshop, RecSys '15.
- de Macedo, A.Q., Marinho, L.B., Santos, R.L.T. (2015) Context-Aware Event Recommendation in Event-based Social Networks. RecSys '15. doi:10.1145/2792838.2800187
- Reiter, E., Dale, R. (2000) *Building Natural Language Generation Systems*. Cambridge University Press.
- Rendle, S., Freudenthaler, C., Gantner, Z., Schmidt-Thieme, L. (2009) BPR: Bayesian Personalized Ranking from Implicit Feedback. UAI '09.
- Ye, M., Yin, P., Lee, W.-C., Lee, D.L. (2011) Exploiting Geographical Influence for Collaborative Point-of-Interest Recommendation. SIGIR '11. doi:10.1145/2009916.2009962
- Regulation (EU) 2016/679 (GDPR), Art. 5(1)(c), Art. 21.
