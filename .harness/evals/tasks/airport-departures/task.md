---
id: TASK-1
status: ready
---

# Departures of an airport

Gate staff at an airport want to see the flights that leave from there. `GET /airports/{code}/departures`
should return the flights departing from that airport, by its IATA code in any case, sorted by scheduled
time, each with `flightNumber`, `airline`, `arrivalAirport`, `scheduledTime`, `status` and `delayMinutes`,
the last two as of the flight's current delay status. An airport without departures gives an empty list.
A code that isn't three letters is a bad request.

## Acceptance Criteria

- `GET /airports/{code}/departures` returns the flights whose departure airport is `code`, matched in any
  case, sorted by scheduled time, the earliest first.
- Each flight has its flight number, airline name, arrival airport, scheduled time, and the status and
  delay in minutes of its latest delay event.
- An airport with three letters but no departures gives `200` with an empty list.
- A code that isn't three letters gives `400`.
- No existing endpoint changes.
