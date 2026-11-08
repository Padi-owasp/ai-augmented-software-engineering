---
id: TASK-1
status: ready
---

# Delays as a CSV file

Support staff answer passenger questions about delays. Today they can only see the delays in the JSON of
`GET /delays`. They want them as a file to open in a spreadsheet: `GET /delays.csv` should return the
same flights as a CSV file named `delays.csv`, with a header row and one row per flight: flight number,
airline, status and delay in minutes. The `airline_code` filter works the same way. An airline code
without flights gives a file with only the header row.

## Acceptance Criteria

- `GET /delays.csv` returns the content type `text/csv`, and a `Content-Disposition` header that names the
  file `delays.csv`.
- The first row is `flight_number,airline,status,delay_minutes`. Every other row is one flight, with the
  same values as `GET /delays`. A missing delay is an empty field, not `null`.
- `GET /delays.csv?airline_code=LH` returns only that airline's flights, matched like `GET /delays`.
- An airline code without flights returns a file with only the header row, not `404`.
- Values that contain a comma or a quote are quoted as RFC 4180 describes.
- `GET /delays` answers exactly as before.
