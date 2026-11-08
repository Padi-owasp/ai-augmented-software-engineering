---
id: TASK-1
status: ready
---

# Filter delays by a minimum delay

Support staff want to see only the flights that are seriously delayed. `GET /delays` should accept a
`min_delay` parameter, in minutes, and then return only the flights whose current delay is at least that
long. It works together with the existing `airline_code` filter. Flights that are on time or cancelled
have no delay, so they are left out when `min_delay` is given. If no flight is delayed that long, the
answer is an empty list, not an error. A `min_delay` that is negative or not a number is a bad request.

## Acceptance Criteria

- `GET /delays?min_delay=<minutes>` returns only the flights whose latest delay event has a delay of at
  least that many minutes. On-time and cancelled flights are left out.
- The filter is applied to the flight's latest delay event, the same one `GET /delays` shows, not to any
  earlier event.
- `min_delay` works together with `airline_code`.
- No flight delayed that long gives `200` with an empty list. An unknown `airline_code` still gives `404`.
- A negative `min_delay`, or one that isn't a number, gives `400`.
- Without `min_delay`, `GET /delays` answers exactly as before.
