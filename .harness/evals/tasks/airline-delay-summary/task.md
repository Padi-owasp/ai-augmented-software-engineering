---
id: TASK-1
status: ready
---

# Delay summary of an airline

Operations want to compare airlines at a glance. `GET /airlines/{code}/delay-summary` should return, for
one airline, how many of its flights are on time, delayed and cancelled right now, and the average delay
of its delayed flights in minutes, as `code`, `name`, `flights`, `onTime`, `delayed`, `cancelled` and
`averageDelayMinutes`. An airline without delayed flights has no average. An unknown airline is not
found.

## Acceptance Criteria

- `GET /airlines/{code}/delay-summary` returns `code`, `name`, `flights`, `onTime`, `delayed`, `cancelled`
  and `averageDelayMinutes`: the airline, its number of flights, and how many of them are on time,
  delayed and cancelled by their latest delay event.
- The average delay is the mean delay in minutes of the airline's delayed flights, by their latest event,
  as a number with decimals, not rounded to whole minutes.
- An airline without delayed flights has no average: `null`, not `0`.
- The code matches in any case. An unknown airline gives `404`.
- No existing endpoint changes.
