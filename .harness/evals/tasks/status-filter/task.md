---
id: TASK-1
status: ready
---

# Filter delays by status

Support staff often look for one kind of flight only, for example the cancelled ones. `GET /delays` gets a
`status` parameter.

## Acceptance Criteria

- `GET /delays?status=<status>`, with `on_time`, `delayed` or `cancelled`, returns only the flights whose
  latest delay event has that status, not an earlier one. A flight without delay events is on time.
- The status is accepted in any case, for example `CANCELLED` or `Cancelled`.
- `status` works together with `airline_code`. No flight with that status gives `200` with an empty list,
  an unknown `airline_code` still gives `404`.
- Without `status`, or with a blank one, `GET /delays` answers exactly as before.
- Any other `status` gives `400`.
