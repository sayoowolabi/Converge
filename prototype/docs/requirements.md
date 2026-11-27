# Converge — Requirements Specification

Nov 11, 2026

Converge has 75 functional and 32 non-functional requirements, plus 5 items explicitly out of scope. They replace the initial draft (FR1–FR53, NFR1–NFR25), bringing it in line with the interviews, the attendee survey and the design work completed up to 10 November 2026. Functional requirements are grouped by the platform modules in the logical architecture, so each group maps directly onto a set of use cases in the catalogue.

## 1. Introduction

**Scope.** Converge is a web app (React) and mobile app (React Native/Expo) on one Express API and one PostgreSQL + PostGIS database. It covers venue listing and booking, event creation and ticketing, map-based discovery, recommendations, event communities and analytics for organisers and venue operators in Ireland. Where an early source and a later design artefact disagree, the later artefact is treated as current. Section 5 lists those decisions.

**Priority (MoSCoW).** Must = needed for a working core system and the main project objectives. Should = important, planned for a later increment. Could = desirable if time allows. Won't = out of scope for this release. The initial draft's High/Moderate/Low mostly maps to Must/Should/Could; changes are listed in Section 5.

**User Contact.** This column names the stakeholder the requirement serves, followed by the source that evidences it.

| Code | Stakeholder or source |
| --- | --- |
| Attendee | Discovers events, buys tickets, joins communities |
| Organiser | Books venues, creates and runs events (individuals or social clubs) |
| Venue Operator | Owns or manages a venue listing; includes venue staff added to it |
| Admin | Platform administrator |
| Guest | Unregistered visitor |
| Developer | The project itself (F. Owolabi): technical and quality constraints |
| INT1, INT2 | Interview 1 and Interview 2 with event organisers (question number given as Q) |
| SURV | Converge Attendee Survey, 17 valid responses (Oct–Nov 2026) |
| PROP | FYP Project Proposal (31 Oct 2026) |
| ADR | Converge Architecture Decision Record (ADR 001–012) |
| ERD, SPAT | Database design (ERD) and Spatial schema design |
| ML | ML and Recommendation Design |
| RBAC | RBAC Permissions Matrix |
| BST, EST, TST | Booking, Event and Ticket state transition tables (transition IDs such as BT2, EX4, TX3) |
| UC3, ARCH | Use case UC3 (Manage a Venue Listing and Availability) and the architecture diagrams |

**Reading a requirement.** "Shall" statements are mandatory behaviour for that requirement; text after "Acceptance:" is the test condition. State names (Pending, Approved, Confirmed and so on) are those in the state transition tables.

## 2. Functional requirements

### 2.1 Accounts and access

| Req ID | Name of Req | Description | Priority | User Contact |
| --- | --- | --- | --- | --- |
| FR 1 | Register an account | A guest shall register with an email address and password through the managed identity service and choose at least one role: attendee, organiser or venue operator. The email address shall be verified before the user can request a booking, buy a ticket or post in a community. Acceptance: an unverified account is blocked from those three actions. | Must | Guest, all roles — RBAC, ADR 008 |
| FR 2 | Sign in, sign out and reset password | Registered users shall sign in and out on web and mobile and reset a forgotten password by an emailed link. Sessions use short-lived access tokens that the API verifies on every request. | Must | All roles — RBAC, ADR 008 |
| FR 3 | Role-based access control | The system shall restrict every feature and record to the roles in the RBAC matrix (Guest, Attendee, Organiser, Venue Operator, Admin), including ownership checks (own resources only) and scope checks (e.g. staff of this venue, holder of a ticket for this event). Acceptance: any request outside a user's permissions returns 403 and changes nothing. | Must | All roles — RBAC, PROP, ADR 008 |
| FR 4 | Hold several roles | One account shall be able to hold more than one role (for example an organiser who also attends events) and switch between role views without signing in again. | Should | Organiser — INT1 Q1, ERD |
| FR 5 | Manage profile and interests | Users shall create and edit a profile with display name, photo, bio and interests chosen from the platform's event categories. Declared interests feed recommendations (FR 43, FR 44). | Must | All roles — PROP, ERD |
| FR 6 | Profile privacy controls | Users shall control which profile fields other community members can see, may stay anonymous (display name only) until an event, and choose whether they accept direct messages. Acceptance: a hidden field never appears in another user's view or API response. | Must | Attendee — SURV, PROP (Nkuna and Coetzee) |
| FR 7 | Organisations | An organiser shall create an organisation profile (name, logo, description, social links) and add members as owner, admin or member. Booking requests and events can be made on behalf of the organisation, and its members can manage them. | Should | Organiser — INT1 Q1, INT2 Q1, ERD |
| FR 8 | Export and delete personal data | Users shall request a downloadable copy of their personal data and delete their account. Deletion anonymises the user while keeping order, ticket and booking records intact, and removes them from future recommendation training. | Should | All roles — GDPR, ERD, ML |

### 2.2 Venue management

| Req ID | Name of Req | Description | Priority | User Contact |
| --- | --- | --- | --- | --- |
| FR 9 | Create a venue listing | A venue operator shall create a listing with name, description, address and Eircode, standing and seated capacity, facilities from a fixed list with quantities, photos with alt text, opening hours, house rules and contact details. A new listing stays in Draft until published. | Must | Venue Operator — PROP, UC3, ERD |
| FR 10 | Locate venue on the map | The operator shall set the venue's location by geocoding the Eircode or address, or by dropping a pin on the map. The system shall reject locations outside Ireland, refuse to publish a venue without a location, and derive the venue's area and nearest public-transport stop with walking distance. | Must | Venue Operator, Organiser — UC3, SPAT, INT1 Q3, INT2 Q3 |
| FR 11 | Venue packages and pricing | The operator shall define bookable packages, each with a pricing model (flat fee, per person, minimum spend or revenue share), price, deposit, minimum and maximum guests, and inclusions. Prices shall be shown to organisers before they request a booking. | Should | Organiser, Venue Operator — INT1 Q2, INT2 Q2, ERD |
| FR 12 | Set availability | The operator shall add, change and remove time windows when the venue can be booked. Windows for one venue shall not overlap. Acceptance: the system refuses a change that would remove time already held by an Approved or Confirmed booking and shows the clashing booking. | Must | Venue Operator — UC3, ERD |
| FR 13 | Edit, publish or archive a venue | The operator shall edit, publish, unpublish and archive a listing. A venue with Approved or Confirmed bookings cannot be archived until they are resolved. A change of location updates the location of the venue's events. | Must | Venue Operator — UC3, RBAC, SPAT |
| FR 14 | Venue staff | The venue owner shall add staff accounts to a venue as manager or staff and remove them. Managers can handle bookings and messages; staff can check in tickets for events at that venue. | Should | Venue Operator — UC3, RBAC, ERD |

### 2.3 Venue search and booking

| Req ID | Name of Req | Description | Priority | User Contact |
| --- | --- | --- | --- | --- |
| FR 15 | Search venues | Organisers shall search published venues by location and radius, date and time slot, guest numbers, required facilities and budget. Results shall appear on a map and in a list showing distance, capacity, price guide and nearest public-transport stop. | Must | Organiser — INT1 Q2–Q3, INT2 Q2–Q3, PROP, SPAT |
| FR 16 | View venue details | Organisers shall view a venue's photos, facilities, packages and pricing, availability calendar, map location, transport access and the ratings of past events held there. | Must | Organiser — INT2 Q4, PROP |
| FR 17 | Shortlist and compare venues | Organisers shall save venues to a shortlist and compare up to four side by side on capacity, estimated cost, facilities, distance and transport access. | Should | Organiser — PROP, ERD |
| FR 18 | Venue recommendations | The system shall rank candidate venues for an organiser's search. It first filters on availability, no clashing booking, capacity and required facilities, then scores capacity fit, optional facilities, distance, transport access, cost against budget, event ratings, venue responsiveness and choices of similar organisers. Each result shall show the main reasons for its rank. | Should | Organiser — PROP, ML |
| FR 19 | Request a booking | An organiser shall request a booking for a date and time inside the venue's availability, with package, expected guests, requirements (equipment, layout, catering) and a message. The request starts as Pending and the venue is notified (BT1). Acceptance: a slot already Confirmed for another organiser cannot be requested (BX1). | Must | Organiser — BST, INT2 Q4, PROP |
| FR 20 | Approve or decline a booking | The venue's owner or manager shall view Pending requests alongside any clashing bookings and approve or decline them, giving a reason when declining. Approval moves the booking to Approved and holds the date (BT2); declining moves it to Rejected (BT3). The organiser is notified either way. | Must | Venue Operator, Organiser — BST, RBAC |
| FR 21 | Prevent double bookings | The system shall never hold two Approved or Confirmed bookings for overlapping times at the same venue, enforced by the database. Acceptance: when two staff approve clashing requests at the same moment, exactly one succeeds and the other sees a clear error (BX2, BX3). | Must | Venue Operator, Organiser — BST, ADR 006, INT1 Q4 |
| FR 22 | Confirm booking with a deposit | The organiser shall confirm an Approved booking by paying the package deposit through the payment provider (test mode); with no deposit, confirmation needs no payment. The booking moves to Confirmed, the date is locked and a confirmation is sent (BT6). A deposit received after cancellation is refunded automatically (BX4). | Must | Organiser, Venue Operator — BST, INT2 Q4 |
| FR 23 | Withdraw or cancel a booking | The organiser shall withdraw a Pending request (BT4) or cancel an Approved booking (BT7), releasing the date. A Confirmed booking can be cancelled only before the cancellation cutoff and also cancels its linked event (BT8). Acceptance: after the cutoff the system blocks cancellation and tells the organiser to contact the venue (BX5). | Must | Organiser — BST |
| FR 24 | Automatic booking state changes | The system shall move a Pending request to Expired when the venue has not responded within 72 hours, notifying the organiser (BT5), and move a Confirmed booking to Completed after its date passes (BT9). Rejected, Expired, Cancelled and Completed bookings cannot change further (BX6, BX7). | Must | Organiser, Venue Operator — BST, INT1 Q4 |
| FR 25 | Booking messages | Organisers and the venue's owner or managers shall exchange messages in a thread attached to each booking request, with the full history kept on the booking. | Should | Organiser, Venue Operator — INT1 Q4, INT2 Q4, RBAC |

### 2.4 Event management

| Req ID | Name of Req | Description | Priority | User Contact |
| --- | --- | --- | --- | --- |
| FR 26 | Create an event from a booking | An organiser shall create an event only from one of their Confirmed bookings, one event per booking (ET1). The event's start and end shall fall inside the booked time, and its location is taken from the venue. Acceptance: without a Confirmed booking the organiser is prompted to book a venue first (EX1). | Must | Organiser — EST, ERD, PROP |
| FR 27 | Event details | The organiser shall enter title, description, category, start and end time, cover image and gallery (with alt text) and extra details such as age limit, dress code and tags. | Must | Organiser — PROP, ERD |
| FR 28 | Ticket types | The organiser shall define one or more ticket types, each with name, description, price in euro (free allowed), quantity, maximum per order and sales start and end times. | Must | Organiser — PROP, ERD |
| FR 29 | Publish an event | The organiser shall publish a Draft event, making it visible on the map and in search and opening ticket sales (ET2). Acceptance: publishing is blocked when the linked booking is not Confirmed (EX2) or no ticket type exists (EX3). | Must | Organiser — EST |
| FR 30 | Edit, unpublish or delete an event | The organiser shall edit event details at any time before completion. A Published event can be unpublished only while no tickets are sold (ET4, EX4); a Draft can be deleted, releasing its link to the booking (ET3). | Must | Organiser — EST, RBAC |
| FR 31 | Cancel an event | The organiser or an admin shall cancel a Published or Sold Out event with a reason. All paid tickets are refunded and ticket holders notified (ET7, ET8). Cancelling the linked booking cancels the event in the same way (ET9, ET10). | Must | Organiser, Attendee — EST, TST |
| FR 32 | Sold-out handling | The system shall mark a Published event Sold Out when no tickets remain, closing sales (ET5), and return it to Published if a ticket is released (ET6). | Must | Organiser, Attendee — EST |
| FR 33 | Event completion | After its end time, the system shall move a Published or Sold Out event to Completed, close sales and generate its analytics (ET11, ET12). Completed, Cancelled and Deleted events cannot change further (EX6). | Must | Organiser — EST |
| FR 34 | Sales and attendee list | The organiser shall view ticket sales by ticket type, remaining capacity and the attendee list with check-in status. Venue staff see the same for events at their venue. | Must | Organiser, Venue Operator — RBAC, PROP |
| FR 35 | Announcements to ticket holders | The organiser shall send an announcement to all ticket holders of an event, delivered in the app, by email and in the event community. | Should | Organiser — INT2 Q8 |
| FR 36 | Promo codes | The organiser shall create promo codes per event with a percentage or fixed discount, a usage limit and a validity period. | Could | Organiser — ERD |

### 2.5 Event discovery and recommendations

| Req ID | Name of Req | Description | Priority | User Contact |
| --- | --- | --- | --- | --- |
| FR 37 | Interactive event map | Guests and users shall browse upcoming published events on an interactive map that loads events for the visible area and clusters dense markers. | Must | Guest, Attendee — SURV, PROP, SPAT |
| FR 38 | Radius search | Users shall find events within a chosen radius of their current location or a chosen point, sorted nearest first. The user's position is used for that request only and never stored. | Must | Guest, Attendee — SURV, SPAT |
| FR 39 | Filter and keyword search | Users shall filter events by category, date range, maximum price and area, and search by keyword across titles and descriptions. | Must | Guest, Attendee — SURV, PROP |
| FR 40 | Event page | Users shall view an event's details, organiser, venue, map location, nearest transport stop, ticket types and availability, and the organiser's ratings from past events. | Must | Guest, Attendee — SURV, PROP |
| FR 41 | Save events | Signed-in users shall save events and view their saved list. | Should | Attendee — ERD |
| FR 42 | Record interactions | The system shall record event views, saves, shares, purchases and check-ins, and venue views, shortlists, enquiries and bookings, as input to recommendations and analytics. | Must | Developer — ML |
| FR 43 | Popular events for new users | Users with little or no activity shall receive recommendations weighted by recent popularity and distance and matched to their declared interests, so recommendations work from the first visit (cold start). | Must | Attendee — PROP (Ifada et al.), ML |
| FR 44 | Personalised event recommendations | The system shall recommend upcoming events nearby using a weighted hybrid of content-based filtering, feature-based matrix factorisation, distance decay and popularity, with personalisation increasing as the user's activity grows. Each recommendation shall show its main reason (e.g. "Because you like Comedy"). | Must | Attendee — SURV, PROP, ML |
| FR 45 | Turn off personalisation | Users shall be able to turn off personalised recommendations. They then receive popularity- and distance-based results only, and their interactions are excluded from model training. | Should | Attendee — ML, GDPR Art. 21 |

### 2.6 Ticketing and check-in

| Req ID | Name of Req | Description | Priority | User Contact |
| --- | --- | --- | --- | --- |
| FR 46 | Buy tickets | A signed-in user shall choose ticket types and quantities (up to the per-order maximum) for a Published event inside its sales window and pay through the payment provider (test mode). Tickets are held as Reserved for 10 minutes while the user pays (TT1) and become Paid on success (TT2). Acceptance: tickets cannot be reserved for Draft, Sold Out, Cancelled or Completed events (TX1). | Must | Attendee — TST, PROP, SURV |
| FR 47 | Show the full price before payment | Before payment, the system shall show subtotal, any promo discount, any booking fee and the total. The ticket price shown on the event page shall be the price the attendee pays. | Should | Organiser, Attendee — INT1 Q5, INT2 Q5 |
| FR 48 | Prevent overselling | The system shall never issue more tickets than a ticket type's quantity, enforced by the database. Acceptance: when two attendees try to reserve the last ticket at the same moment, exactly one succeeds (TX2, EX5). | Must | Organiser, Attendee — TST, ADR 006 |
| FR 49 | Release unpaid reservations | A reservation whose payment fails or is not completed within 10 minutes shall be released and the ticket returned to sale (TT3, TT4). A payment confirmation arriving after release shall be refunded automatically (TX7). | Must | Attendee, Organiser — TST, ADR 006 |
| FR 50 | QR tickets and confirmation | Each Paid ticket shall have a unique, unguessable QR code shown in the attendee's account on web and mobile, and the attendee shall receive a confirmation email with the ticket details. | Must | Attendee — SURV, TST, PROP |
| FR 51 | Ticket and purchase history | Users shall view their current and past tickets and orders, including refunds. | Should | Attendee — RBAC |
| FR 52 | Check in tickets | The event's organiser, or staff of its venue, shall scan a ticket's QR code at entry. A Paid ticket for that event on the event day shall be accepted and marked Checked In (TT5). | Must | Organiser, Venue Operator — TST, RBAC, PROP |
| FR 53 | Reject invalid tickets | The scanner shall reject and explain: "Ticket already used" with a duplicate alert (TX3), "Ticket not valid" for refunded or released tickets (TX4), "Ticket is for another event or date" (TX5) and unknown codes. A user who is not staff for the event gets 403 (TX8). Every scan attempt and its result shall be logged. | Must | Organiser, Venue Operator — TST, ERD |
| FR 54 | Refunds for cancelled events | When an event is cancelled, the system shall refund every Paid ticket, invalidate its QR code and notify the holder (TT7). | Must | Attendee — TST, EST |
| FR 55 | Request a refund | An attendee shall request a refund for a Paid ticket before the event's refund cutoff; the ticket becomes Refunded, its QR code is invalidated and stock is returned (TT6). Acceptance: after the cutoff the request is blocked and the attendee is told the window has closed (TX6). | Should | Attendee — TST |
| FR 56 | Record no-shows | When an event ends, Paid tickets that were never checked in shall be marked No Show (TT8) and counted in attendance analytics. | Should | Organiser — TST |
| FR 57 | Transfer a ticket | A ticket holder shall transfer a Paid ticket to another registered user at no charge; the old QR code is invalidated and a new one issued. Resale is excluded (WN 3). | Could | Attendee — RBAC |

### 2.7 Event communities and social features

| Req ID | Name of Req | Description | Priority | User Contact |
| --- | --- | --- | --- | --- |
| FR 58 | Event community | Each event shall have a discussion space that only its ticket holders and organiser can view and join. It opens when the event is published and closes to new posts 7 days after the event ends. | Should | Attendee — SURV, PROP (Lu et al.), RBAC, ERD |
| FR 59 | Post and reply | Community members shall post, reply in threads and delete their own posts. New posts shall appear without refreshing the page; if live updates are unavailable, refreshing still shows them. | Should | Attendee — PROP, ADR 009 |
| FR 60 | Attending alone | Ticket holders shall mark themselves as attending alone and as open to messages for that event, so others can find people to meet. | Should | Attendee — SURV, PROP |
| FR 61 | Shared interests | Within a community, the system shall show the interests a member shares with each other member, subject to both users' privacy settings (FR 6). | Should | Attendee — SURV |
| FR 62 | Direct messages | Community members shall send direct messages to other members who accept messages and have not blocked them. | Could | Attendee — PROP, ERD |
| FR 63 | Moderate a community | The organiser (and admins) shall pin and remove posts in their event's community; removed posts are hidden but kept for review. | Must | Organiser, Attendee — SURV, RBAC |
| FR 64 | Report and block | Users shall report a user, post, message, event or venue with a reason, and block another user, which hides that user's content and stops their messages. | Must | Attendee — PROP, ERD |
| FR 65 | Event reviews | After an event is Completed, attendees who checked in shall rate it from 1 to 5 with an optional comment, once per event. Ratings shall appear on the organiser's events and the venue's page. | Should | Organiser, Attendee — INT2 Q7, BST (BT9), ERD |

### 2.8 Notifications

| Req ID | Name of Req | Description | Priority | User Contact |
| --- | --- | --- | --- | --- |
| FR 66 | In-app and email notifications | The system shall notify users in the app, and by email where they allow it, of: new booking requests; booking approved, declined, expired, confirmed or cancelled; ticket purchase; event cancellation and refunds; organiser announcements; and replies to their community posts. Notifications show as read or unread. | Must | Organiser, Venue Operator, Attendee — BST, EST, TST, INT1 Q4 |

### 2.9 Analytics and insights

| Req ID | Name of Req | Description | Priority | User Contact |
| --- | --- | --- | --- | --- |
| FR 67 | Organiser dashboard | Organisers shall view, per event and across events, ticket sales over time, revenue, sell-through by ticket type, attendance (check-ins and no-shows) and engagement (views, saves, community activity, ratings). | Should | Organiser — INT2 Q7, PROP |
| FR 68 | Venue dashboard | Venue operators shall view bookings and occupancy over time, the performance of events held at the venue and booking revenue. | Should | Venue Operator — PROP |
| FR 69 | Bar sales import and analysis | Venue operators shall upload bar sales as a CSV file. The system shall match sales to events by time and show them in 15-minute intervals with the peak period highlighted. | Could | Venue Operator — PROP |
| FR 70 | Ticket sales forecast | For events on sale, the system shall forecast final ticket sales with a likely range (10th–90th percentile) and flag events selling well below similar past events. | Could | Organiser — ML |
| FR 71 | Plain-language insights | The system shall detect notable results (sales peaks, under-performing events, best-performing event types) with statistical methods and present the top 3–5 as short sentences next to the figures they come from. No insight shall be drawn from fewer than a minimum number of events. | Could | Organiser, Venue Operator — PROP, ML, ARCH |

### 2.10 Administration

| Req ID | Name of Req | Description | Priority | User Contact |
| --- | --- | --- | --- | --- |
| FR 72 | Manage users | Admins shall search users, view their roles, change roles, and suspend or reactivate accounts. A suspended user cannot sign in. | Should | Admin — RBAC |
| FR 73 | Review reports | Admins shall work through a queue of reports (open, reviewing, actioned, dismissed) and act on them: remove content, unpublish an event or venue, or suspend a user. | Should | Admin — RBAC, ERD |
| FR 74 | Audit log | Every admin action shall be logged with admin, action, target and time, and admins shall be able to view the log. | Should | Admin — RBAC, ERD |
| FR 75 | Manage reference data | Admins shall manage the event categories and venue facilities lists used across the platform. | Could | Admin — RBAC |

## 3. Non-functional requirements

| Req ID | Name of Req | Description | Priority | User Contact |
| --- | --- | --- | --- | --- |
| NFR 1 | Map and search response time | Map, radius search, venue search and recommendation results shall load within 3 seconds under normal conditions. The spatial query itself shall take under 50 ms at 200,000 events (1.7 ms measured in the spatial benchmark). | Must | Attendee, Organiser — SPAT, PROP |
| NFR 2 | Check-in response time | A QR scan shall return accepted or rejected within 2 seconds. | Must | Organiser, Venue Operator — PROP |
| NFR 3 | Concurrent load | The system shall serve at least 100 concurrent test users without failed requests or response times beyond NFR 1 and NFR 2. | Should | Developer — PROP |
| NFR 4 | Recommendations off the request path | Recommendation requests shall use precomputed model scores; model training and scoring run as scheduled batch jobs and never delay a user request. | Should | Developer — ML |
| NFR 5 | Encryption in transit | All traffic between clients, API, database and external services shall use HTTPS or TLS. | Must | All roles — PROP |
| NFR 6 | Secure authentication | Sign-in, password storage (hashed, never plain text), password reset and token expiry shall be handled by the managed identity service; the API shall verify the access token on every request. | Must | All roles — ADR 008 |
| NFR 7 | Server-side authorisation and API-only data access | Role and ownership checks shall be enforced by the API, not only hidden in the interface. Web and mobile clients shall never read or write the database directly; every data operation goes through the API. | Must | All roles — ADR 008, ADR 011, RBAC |
| NFR 8 | No card data stored | Converge shall never receive or store card details; the payment provider handles all payment data and Converge stores only payment and refund references. | Must | Attendee, Organiser — PROP, ERD |
| NFR 9 | Input validation | Every request body shall be validated against a schema at the API boundary, all database access shall be parameterised, and user content shall be escaped on display, protecting against SQL injection and XSS. | Must | Developer — ADR 002 |
| NFR 10 | Secrets management | API keys and tokens shall be kept out of the repository; map tokens shall be restricted to the app's own domains. | Should | Developer — ADR 007 |
| NFR 11 | GDPR compliance | Personal data shall be collected with consent and kept to the minimum needed. User coordinates shall be used per request and never stored. Users can export or delete their data (FR 8) and object to profiling (FR 45). | Must | All roles — SPAT, ML, PROP |
| NFR 12 | No personal data to external AI services | No personal or attendee-level data shall be sent to an external AI model provider. Recommendation and analytics models run on Converge's own infrastructure. | Must | All roles — ML, ADR 010 |
| NFR 13 | Database-enforced integrity | Booking clashes, overselling, single-use check-in, valid event times and valid locations shall be enforced by database constraints and atomic updates, so they hold under concurrent requests whichever code path writes. | Must | Developer — ADR 006, ERD |
| NFR 14 | Consistent payment handling | A ticket or deposit shall be confirmed only after the payment provider reports success, and each payment notification shall be processed exactly once, so retries never create duplicate tickets or refunds. | Must | Attendee, Organiser — ADR 006 |
| NFR 15 | Error handling and recovery | Users shall see clear error messages. A failed payment or lost connection shall leave no partial booking, order or ticket. | Should | All roles — PROP |
| NFR 16 | Backups | The production database shall be backed up at least daily, and a restore shall be tested before the final demonstration. | Should | Developer — ADR 004 |
| NFR 17 | Availability | The deployed system shall be available for testing and demonstration with planned downtime only; hosting shall not pause through inactivity during the demonstration period. | Should | Developer — ADR 004 |
| NFR 18 | Graceful degradation of live updates | If live updates are unavailable, communities and notifications shall still work by refreshing. | Should | Attendee — ADR 009 |
| NFR 19 | Ease of use | A first-time user shall complete a core task without help: find a venue and request a booking, create and publish an event, or find an event and buy a ticket. Target: at least 80% of usability-test participants complete each task unaided. | Must | All roles — PROP |
| NFR 20 | Responsive web interface | The web app shall be usable on screen widths from 360 px (mobile) to 1920 px (desktop). | Must | All roles — PROP |
| NFR 21 | Accessibility | The interface shall meet WCAG 2.1 AA where feasible, including colour contrast, alt text on images and full keyboard navigation on web. | Should | All roles — ERD |
| NFR 22 | Consistent web and mobile experience | Shared features shall look and behave the same on web and mobile, using the same terms, states and validation messages. | Should | All roles — ADR 003 |
| NFR 23 | Browser support | The web app shall work on current versions of Chrome, Firefox, Safari and Edge. | Must | All roles — PROP |
| NFR 24 | Mobile platforms | The mobile app shall run on Android and iOS from one React Native (Expo) codebase. | Must | Attendee — PROP, ADR 003 |
| NFR 25 | One backend, shared types | Web and mobile shall use one API and one database, sharing entity types and validation schemas from a single package. | Must | Developer — ADR 001, ADR 003 |
| NFR 26 | Layered, modular architecture | The API shall be layered (routes, controllers, services, data access) and organised into modules (accounts, venues, bookings, events, ticketing, communities, recommendations, analytics), each with its own database schema, so features can be added by increment. | Must | Developer — ADR 002, ARCH, ERD |
| NFR 27 | Type safety | All application code shall be TypeScript, type-checked before each commit, with the database schema as the single source of types. | Should | Developer — ADR 001, ADR 005 |
| NFR 28 | Automated tests | Automated tests shall cover booking clashes, ticket availability, every valid and invalid state transition in the state tables, role permissions and the recommendation scoring functions. A regression test shall fail if recommendation quality (NDCG@10) drops below the last accepted run. | Must | Developer — PROP, BST, EST, TST, ML |
| NFR 29 | Version control and AI citation | Code shall be kept in Git on GitHub with clear commit messages; every AI-assisted change shall be logged (date, prompt summary, files affected) and noted in its commit. | Must | Developer — ADR 012 |
| NFR 30 | Reproducible models | Model training shall use fixed random seeds and record its parameters, data cut-off and metrics; only one model version per model type is active at a time. | Should | Developer — ML |
| NFR 31 | Scalability | The system shall scale through cloud hosting without redesign: the database host can be changed by configuration and map rendering can move to server-side tiles without schema changes. | Could | Developer — ADR 004, SPAT |
| NFR 32 | Regional settings | The platform shall operate for Ireland: prices in euro, times stored in UTC and shown in Irish time (Europe/Dublin), and locations limited to Ireland. | Should | All roles — SPAT, ERD |

## 4. Out of scope for this release

The following items are explicitly excluded so they are not mistaken for gaps when mapping use cases.

| Req ID | Name of Req | Description | Priority | User Contact |
| --- | --- | --- | --- | --- |
| WN 1 | Live payments | Payments, deposits and refunds run in the payment provider's test mode only; no real money is taken or paid out to organisers or venues. | Won't | Developer — Initial FR51, ADR 006 |
| WN 2 | Point-of-sale integration | Bar sales come only from file upload (FR 69), not from a live connection to venue till systems. | Won't | Venue Operator — Initial FR52 |
| WN 3 | Ticket resale | Attendees cannot resell tickets to each other for money. | Won't | Attendee — Initial FR53 |
| WN 4 | Search-engine-optimised event pages | Public event pages are not built for search engine indexing. | Won't | Organiser — ADR 003 |
| WN 5 | External AI for core features | No recommendation, forecast or insight figure depends on an external LLM; any LLM use (e.g. summarising a long community thread) is an optional extra behind a feature flag. | Won't | Developer — ML |

## 5. Changes, decisions and open issues

### 5.1 Decisions taken where sources disagreed

1. **Booking lifecycle follows the state table.** The table adds Approved → Confirmed (deposit paid) and Completed, and uses "Rejected" where the ERD uses "declined". FR 19–FR 24 follow the state table; the ERD's booking status enum needs Confirmed and Completed.
2. **Events need a Confirmed booking, not just an Approved one** (EST ET1, ET2). The ERD trigger currently checks "approved" and should be updated.
3. **Event and ticket states follow the state tables.** Sold Out and Deleted (events) and Reserved, Paid, Checked In, Released, No Show (tickets) are not yet in the ERD enums; reservations currently live on orders.
4. **Concurrency uses database constraints and atomic updates (ADR 006)**, replacing the proposal's "serializable isolation" wording.
5. **"AI-assisted" became named in-house methods (ML design).** FR 18, FR 43, FR 44, FR 70 and FR 71 describe the models built inside Converge; external LLMs are out of scope for core features (WN 5).
6. **Identity is managed (ADR 008).** Initial NFR5 (bcrypt) and NFR6 (JWT) are merged into NFR 6, met by the identity service.

### 5.2 Open issues to resolve before the use case catalogue is finalised

- [ ] **LLM in the architecture diagram.** The System Design diagram still sends aggregated figures to an "LLM API" for insight wording, while the ML design uses template text. Decide, then align ARCH or FR 71.
- [ ] **Cutoff values.** Set the booking cancellation cutoff (FR 23) and the ticket refund cutoff (FR 55). Confirm the 72-hour booking expiry and 10-minute ticket hold.
- [ ] **Venue operators not yet interviewed.** Venue requirements (FR 9–FR 14, FR 20, FR 68–FR 69) rest on the proposal and design work only; one venue interview would validate them.
- [ ] **"See which friends are going".** 16 of 17 survey respondents found it useful, but there is no friends or follow model in the design. Decide whether to add it (Could) or exclude it (Won't).
- [ ] **Ticket transfer (FR 57).** It is in the RBAC matrix but not in the ticket state table; add a transition or drop it.
- [ ] **Registration approval and waitlists.** Interview 2 valued manually approving registrations (as on Luma); not yet in the design.
- [ ] **Minimum sample size for insights (FR 71)** is not yet set.

### 5.3 Traceability to the initial requirements

| Initial ID | New ID | Change |
| --- | --- | --- |
| FR1–FR3 | FR 1–FR 3 | Email verification and ownership/scope checks added |
| FR4 | FR 5 | Interests linked to recommendations |
| FR5 | FR 8 | Deletion now anonymises; priority Moderate → Should |
| FR6 | FR 4 | Low → Should |
| FR7 | FR 9, FR 10, FR 11, FR 13 | Split: listing, map location, packages, edit/archive |
| FR8 | FR 12 | Clash check on availability changes (UC3) |
| FR9, FR10 | FR 20, FR 21 | Concurrent approval case added |
| FR11 | FR 25 | Unchanged in substance |
| FR12 | FR 14 | Low → Should (UC3 includes it) |
| FR13–FR15 | FR 15, FR 16, FR 19 | Budget, transport access and requirements added |
| FR16 | FR 66 | Merged into notifications |
| FR17, FR18 | FR 17, FR 18 | FR 18 Low → Should, method named |
| FR19–FR22 | FR 26–FR 30 | Confirmed-booking rule and state guards added |
| FR23–FR25 | FR 34–FR 36 | Unchanged in substance |
| FR26–FR30 | FR 37–FR 41 | Keyword and area search added |
| FR31, FR32 | FR 44, FR 43 | Moderate → Must; methods named |
| FR33–FR38 | FR 46, FR 48, FR 50, FR 52, FR 53 | Reservation hold and rejection cases added |
| FR39 | FR 54 | Moderate → Must (refund on cancellation is automatic) |
| FR40–FR43 | FR 58–FR 60, FR 62 | Community window set (7 days after the event) |
| FR44 | FR 63, FR 64 | Split: moderation and report/block |
| FR45–FR48 | FR 67–FR 71 | AI insights replaced by named methods; Low → Could |
| FR49, FR50 | FR 72, FR 73 | Moderate → Should |
| FR51–FR53 | WN 1–WN 3 | Unchanged |
| NFR1–NFR3 | NFR 1–NFR 3 | Spatial query target added |
| NFR4–NFR10 | NFR 5–NFR 9, NFR 11 | NFR5 and NFR6 merged into NFR 6 |
| NFR11–NFR13 | NFR 13, NFR 16, NFR 15 | Database enforcement made explicit |
| NFR14–NFR20 | NFR 19–NFR 25 | Usability target (80%) added |
| NFR21–NFR25 | NFR 29, NFR 26, NFR 28, NFR 31, NFR 17 | NFR23 tests Moderate → Must |

**New requirements:** FR 6, FR 7, FR 22–FR 24, FR 32, FR 33, FR 42, FR 45, FR 47, FR 49, FR 51, FR 55–FR 57, FR 61, FR 65, FR 74, FR 75; NFR 4, NFR 10, NFR 12, NFR 14, NFR 18, NFR 27, NFR 30, NFR 32; WN 4, WN 5.

**Sources (project files):** Initial requirements; Interview 1; Interview 2; Converge – Attendee Survey; C23354821 FYP Project Proposal; Converge ADR; Database design (ERD); Spatial schema design and converge\_spatial\_schema.sql; ML and Recommendation Design; RBAC Permissions Matrix; Booking, Event and Ticket State Transition Tables; Use Cases/US3 (UC3); Converge Architecture.
