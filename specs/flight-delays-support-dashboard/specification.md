# Support staff can check an airline's or a flight's delay situation on one web page

Support staff currently have to query the raw `GET /delays` endpoint by hand. This adds an airline overview, a
flight status lookup, and one plain HTML page that the app serves itself, all built on the existing `flights`
table. Airport reference data (scope 3) and the schema normalization (scope 4) are blocked by the constraints
below and are deferred to a follow-up specification (see Clarifications and Non-goals).

## Clarifications

- **Delivery split (decided by a human reviewer)**: options were (a) ship scopes 1, 2 and 5 on the current flat
  `flights` table and leave scopes 3 and 4 to a later specification, (b) also specify the normalized tables and
  airport views now, with implementation gated, or (c) hold the whole feature. Answer: **(a)**. This
  specification therefore covers scopes 1, 2 and 5 only. It doesn't specify any normalized tables or airport
  fields, and the implementation must not add them.

## Definitions

- **Airline code**: the first two characters of a flight number, compared case-insensitively (`LH` for `LH200`).
  This is the rule `GET /delays?airline_code=` already uses.
- **Airline name**: the value of the flight's `airline` column, unchanged (e.g. `LUFTHANSA`).
- **Flight id**: the flight number (e.g. `LX100`), not the internal database id.
- **Active or scheduled flight**: a flight with status `ON_TIME` or `DELAYED`. `CANCELLED` flights are not counted.
- **Error body**: `{"error": "<human-readable message>", "code": "<STABLE_CODE>"}`.

## Acceptance Criteria

### Airline overview: `GET /airlines/{code}`

- `GET /airlines/LH` returns `200`, `Content-Type: application/json`, body
  `{"code": "LH", "name": "LUFTHANSA", "activeOrScheduledFlights": 1}`.
- `GET /airlines/lh` returns the same body as `GET /airlines/LH`. `code` is always uppercase in the response.
- `GET /airlines/LX` returns `{"code": "LX", "name": "SWISS", "activeOrScheduledFlights": 1}` (a `DELAYED` flight counts).
- `GET /airlines/AF` returns `200` with `{"code": "AF", "name": "AIR_FRANCE", "activeOrScheduledFlights": 0}`.
  An airline whose flights are all `CANCELLED` exists, and its count is `0`.
- If an airline has several flights, `activeOrScheduledFlights` is the number of its `ON_TIME` and `DELAYED`
  flights (tested with extra rows inserted in the test, e.g. 2 × `ON_TIME` + 1 × `DELAYED` + 1 × `CANCELLED` → `3`).
- `GET /airlines/ZZ` (well-formed, no flight has that prefix) returns `404` with error code `AIRLINE_NOT_FOUND`.
- A code that isn't exactly two letters or digits (`L`, `LHX`, `L-`) returns `400` with error code
  `INVALID_AIRLINE_CODE`. A blank code (`GET /airlines/%20`) returns the same `400`.
- `GET /airlines/` (no code) doesn't return an airline overview (Spring's default `404`).

### Flight status lookup: `GET /flights/{flightNumber}`

- `GET /flights/LH200` returns `200`, `Content-Type: application/json`, body
  `{"flightNumber": "LH200", "status": "DELAYED", "delayMinutes": 30}`.
- `GET /flights/lh200` returns the same body as `GET /flights/LH200` (case-insensitive exact match; the
  response contains the stored flight number).
- `GET /flights/BA456` returns `{"flightNumber": "BA456", "status": "ON_TIME", "delayMinutes": null}`.
- `GET /flights/AF789` returns `{"flightNumber": "AF789", "status": "CANCELLED", "delayMinutes": null}`.
- `delayMinutes` is the stored value, unchanged. A stored `NULL` is returned as `null`, never as `0`.
- Matching is exact, not by prefix: `GET /flights/LH20` returns `404`.
- `GET /flights/ZZ999` (well-formed, unknown) returns `404` with error code `FLIGHT_NOT_FOUND`.
- A flight number that contains characters other than letters and digits, or that is longer than 10
  characters (`LH-200`, `LH2000000000`), returns `400` with error code `INVALID_FLIGHT_NUMBER`. A blank
  flight number (`GET /flights/%20`) returns the same `400`.
- If several rows have the same flight number, the one with the latest `scheduledTime` is returned (tested
  with an extra row inserted in the test).

### Dashboard page: `GET /dashboard`

- `GET /dashboard` returns `200` with `Content-Type: text/html`. The page is a single static HTML file served
  by the app, with no frontend framework, no external scripts or stylesheets, and no build step.
- The page has a search form with a text input `id="airline-code"` and a search form with a text input
  `id="flight-number"`, each with its own submit button.
- Submitting `LH` in the airline form shows `LH`, `LUFTHANSA` and `1` (labelled as active or scheduled flights)
  on the page, without leaving the page.
- Submitting `LH200` in the flight form shows `LH200`, the status `delayed` and `30` minutes on the page.
  The status labels are `on time` for `ON_TIME`, `delayed` for `DELAYED`, and `cancelled` for `CANCELLED`.
- For a flight whose `delayMinutes` is `null` (`BA456`, `AF789`), the page shows the status and `–` for the delay,
  not `0`.
- When the API returns `404`, the page shows "No airline found for code <CODE>" or "No flight found for
  <NUMBER>". When it returns `400`, the page shows the `error` message from the response.
- Submitting an empty or blank field doesn't call the API. The page shows "Please enter an airline code" or
  "Please enter a flight number".
- A new search replaces the previous result of the same form. The two forms' results are shown independently.
- The page puts the response values into the page as text, not HTML. (A stored value containing `<b>` is shown literally.)

### Unchanged behaviour

- `GET /delays`, with and without `airline_code`, behaves exactly as before. The existing `DelaysControllerTest`
  passes unchanged.
- `GET /` still redirects to `/swagger-ui/index.html`, and `GET /actuator/health` still reports `UP`.
- The `flights` table schema (`schema.sql`) and the seed data (`data.sql`) are unchanged.

## Constraints

- No change to the delay storage schema: architecture review sign-off is pending (feature request constraint).
- No airport reference data is available in-house yet (feature request constraint).
- One plain HTML page served by the app (`src/main/resources/static/` or equivalent). Basic styling only, no login.
- The new endpoints show up in the existing OpenAPI/Swagger UI.

## Non-goals

- **Airport reference data (scope 3)** is deferred. There's no dataset (data team, no ETA), and the `flights`
  table has no departure/arrival airport columns, so adding them is also a schema change. Pick it up in a
  follow-up specification once the dataset and the review sign-off are both available.
- **Normalization into airline/flight/delay-event tables (scope 4)** is deferred until the architecture review
  signs it off. The endpoints above are a contract that the normalized model must keep returning.
- Real-time push or streaming updates. The page shows data as of the moment of the search.
- Customer-facing UI, styling beyond basics, authentication.
- Listing or searching airlines and flights (no list endpoints, no autocomplete).
- Changing `GET /delays` or the `/` redirect.

## Assumptions

Made instead of asking, because this run is unattended:

- **"Active or scheduled"**: the data has no `ACTIVE`/`SCHEDULED` statuses, only `ON_TIME`, `DELAYED` and
  `CANCELLED`. A flight counts as active or scheduled when it isn't `CANCELLED`.
- **"Currently"**: there is no time window. All stored flights count, because the seed data is from 2024 and
  a "today" filter would always return 0.
- **Flight id = flight number**. The internal DB id isn't exposed (api-design rule), and support staff know flight numbers.
- **Airline code/name**: the code is the 2-character flight-number prefix (as in `GET /delays`). The name is
  the stored `airline` value as-is. No airline master data exists before scope 4.
- **Unknown airline → 404**, which matches `GET /delays?airline_code=ZZ`. A known airline with 0 active
  flights → `200` with count `0`.
- **Input formats**: an airline code is exactly 2 letters or digits (IATA). A flight number is 1–10 letters
  or digits. These are validation limits only and don't change any stored value.
- **Page URL** `/dashboard`. The `/` → Swagger redirect is kept so existing users aren't surprised.
- **Null delay** is shown as `–` on the page and returned as `null` by the API, not converted to `0`.

## Risks

- **"Active or scheduled" may mean something else to ops** (e.g. not yet departed). If so, only the counting
  rule changes. Confirm with support staff before release.
- **Prefix-based airline codes are fragile**: codes in flight numbers aren't always the 2-letter IATA code
  (e.g. 3-letter ICAO). Scope 4 (airline table) is meant to fix this, so keep the endpoint contract stable.
- **Duplicate flight numbers**: real flight numbers repeat daily. The "latest scheduled time" rule is a
  stopgap until the delay-event model exists.
- **Flat-table stopgap**: the request says scopes 1–3 need the normalized model to work "correctly and
  efficiently". On the flat table, airline identity comes from the flight-number prefix and the airline count
  is computed over all rows. That's acceptable at today's data volume (20 seed rows). The follow-up
  normalization spec must keep the response contracts above unchanged.
- **Deferred scope may be expected in this delivery**: stakeholders asked for airport names and city/timezone.
  Communicate that scopes 3 and 4 wait on the data team and the architecture review.
