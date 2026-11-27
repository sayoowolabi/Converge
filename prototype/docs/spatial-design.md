# Converge — Spatial Schema Design

Companion to *Database design (ERD)*. SQL: `converge_spatial_schema.sql` (PostgreSQL 16 + PostGIS 3.4, tested).

## Requirements driving the design
- FR13 venue search by location and radius; FR26 events on an interactive map; FR27 events within a radius; FR28 filters (category, date, price); FR31 personalised recommendations; FR46 venue analytics; NFR1 map/search results in under 3 seconds; NFR9 GDPR; NFR24 scalable without redesign.
- Interviews: location was the top venue criterion in both. Venues must be easy to reach by public transport, ideally central so attendees can get the last bus or train home.

## Design decisions
1. **Store points as `geography(Point, 4326)`.** Data arrives as WGS 84 longitude/latitude from Mapbox/Google, and distances come out in metres with no projection step. The PostGIS FAQ recommends `geometry` in a local projection for small areas because it is faster. ITM (EPSG:2157), Ireland's official projected system, was benchmarked: about 35% faster (1.1 vs 1.7 ms) with identical results. The gain is negligible at Converge's scale, and every API call would need `ST_Transform`, so geography was kept. ITM is the documented fallback if performance ever matters.
2. **One source of truth.** Location lives on `venues`. Events copy it with a trigger, which keeps the map query on one table, and a second trigger propagates the change if a venue moves.
3. **GiST indexes, partial on `status = 'published'`.** PostGIS implements an R-tree (Guttman 1984) on GiST (Hellerstein et al. 1995). Partial indexes leave drafts and archived rows out of the index.
4. **Multicolumn GiST `(location, starts_at)` on events** (via btree_gist). Discovery always combines place and time, so one index answers both conditions: 1.7 ms versus 8.0 ms for separate GiST and B-tree indexes.
5. **No SP-GiST or BRIN.** SP-GiST measured 25.6 ms, gave no KNN ordering on geography, and can't include the time column. BRIN suits only very large tables that are physically ordered by location (Ramsey 2021).
6. **Index-friendly operators only.** Radius search uses `ST_DWithin` (never `ST_Distance < x`), viewports use `&&`, and "nearest N" uses `ORDER BY location <-> constant point`.
7. **Reference layers from Irish open data:**
   - `geo.areas`: county and district polygons from Tailte Éireann, stored as geometry. Used only at write time to set `area_id`.
   - `geo.transit_stops`: NTA GTFS stops (CC BY 4.0). Used to precompute each venue's `nearest_stop_id` and `nearest_stop_m`, which answers the interviewees' accessibility concern.
8. **Precompute, don't recompute.** Area and nearest stop are derived by trigger when a venue is saved, so reads never run point-in-polygon or nearest-neighbour searches. Area analytics are a plain `GROUP BY area_id`.
9. **No stored user coordinates.** The client sends its position with each request and it is discarded afterwards. Geolocation data is personal data that needs prior consent (Article 29 WP Opinion 13/2011), and GDPR Art. 5(1)(c) requires data minimisation. Recommendations use event or venue locations plus the request point.
10. **Distance decay for recommendations.** Candidates are bounded with `ST_DWithin` and weighted with a power law, following Ye et al. (2011). Location is an established signal in EBSN event recommendation (Macedo et al. 2015). Liu et al. (2012) found strong locality of social interaction in EBSNs.
11. **Data-quality constraints.** A published venue must have a location, and every location must fall within an Ireland bounding box.
12. **Scaling path (NFR24).** Clustering is done client-side in Mapbox GL at FYP scale. The upgrade is server-side vector tiles with `ST_AsMVT`, with no schema change.

## Benchmark
PostGIS 3.4.2, 200,000 synthetic events (159,779 published), 3,000 venues and 10,000 stops weighted towards Dublin. Each figure is the mean of 300 random Dublin centres, with a 2 km radius and a 30-day window.

| Design | ms/query |
|---|---|
| GiST (location, starts_at), partial (chosen) | 1.7 |
| GiST (location) + B-tree (starts_at) | 8.0 |
| SP-GiST (location) | 25.6 |
| geometry(Point, 2157) ITM, multicolumn | 1.1 |
| No spatial index | 140.4 |

All four production queries use their index, at 2–9 ms with EXPLAIN ANALYZE: radius + date, viewport, venue radius and KNN. The edge-case tests also passed: a venue outside Ireland is rejected, a published venue without a location is rejected, a venue move propagates to 64 of 64 events, and a bulk stop refresh takes 200 ms for 3,000 venues.

## Sources
- Guttman, A. (1984) R-trees: A Dynamic Index Structure for Spatial Searching. SIGMOD '84. doi:10.1145/602259.602266
- Hellerstein, J.M., Naughton, J.F., Pfeffer, A. (1995) Generalized Search Trees for Database Systems. VLDB '95, pp. 562–573.
- Liu, X. et al. (2012) Event-based Social Networks: Linking the Online and Offline Social Worlds. KDD '12. doi:10.1145/2339530.2339693
- Ye, M., Yin, P., Lee, W.-C., Lee, D.L. (2011) Exploiting Geographical Influence for Collaborative Point-of-Interest Recommendation. SIGIR '11. doi:10.1145/2009916.2009962
- de Macedo, A.Q., Marinho, L.B., Santos, R.L.T. (2015) Context-Aware Event Recommendation in Event-based Social Networks. RecSys '15. doi:10.1145/2792838.2800187
- Hsu, J.H.-P. et al. (2023) Two-sided cultural niches... C&T '23. doi:10.1145/3593743.3593758 (already in the proposal)
- Ramsey, P. (2021) (The Many) Spatial Indexes of PostGIS. Crunchy Data blog.
- PostGIS documentation: "Should I use geometry or geography?" FAQ; `<->` KNN operator; ST_DWithin; spatial indexes.
- EPSG:2157 IRENET95 / Irish Transverse Mercator (spatialreference.org).
- NTA GTFS dataset, data.gov.ie (CC BY 4.0).
- Article 29 Data Protection Working Party (2011) Opinion 13/2011 on Geolocation services on smart mobile devices (WP 185).
- Regulation (EU) 2016/679 (GDPR), Art. 5(1)(c) and Art. 25.
