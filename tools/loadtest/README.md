# Research Hub load test

Simulates launch morning: people arriving from the email, watching Emily's video, and members using the hub.

## 1. Install k6 (once)

- Mac: `brew install k6`
- Windows: `winget install k6 --source winget`
- Other: https://grafana.com/docs/k6/latest/set-up/install-k6/

## 2. Smoke test (2 minutes, 10 people)

    k6 run -e PEAK=10 -e MINUTES=2 hub-load.js

If every check passes, go on.

## 3. Launch test

    k6 run -e PEAK=150 -e MINUTES=15 hub-load.js      # a busy first hour
    k6 run -e PEAK=300 -e MINUTES=15 hub-load.js      # double, for headroom

Run it in the evening. Keep the Supabase dashboard open (Reports > Database and API) while it runs.

## 4. Include signed-in members (recommended)

Without tokens the test only covers the public pages. To add members:

1. Sign in to the hub in Chrome with a test account (not an admin).
2. Open DevTools > Application > Local Storage > https://research.aiacanada.com.
3. Open the entry whose name starts with `sb-` and ends with `-auth-token`, and copy the `access_token` value (it starts with `eyJ`).
4. Pass it in (several accounts can be separated by commas):

       k6 run -e PEAK=150 -e MINUTES=15 -e TOKENS="eyJ..." hub-load.js

A token lasts about an hour, so copy it just before the run. Treat it like a password: do not paste it in chat or commit it.
One account is enough to measure speed. Usage counts are limited to 90 a minute per account, so with one token some
of those calls return without saving; that is expected and does not count as a failure.

## Running it in Grafana Cloud instead of on your computer

1. In Grafana, open **Testing & synthetics > Performance > Projects** and pick a project.
2. **Create new test** > **Script Editor** > **Start Scripting**. Delete the example and paste in all of `hub-load.js`.
3. Set `DEFAULT_PEAK` and `DEFAULT_MINUTES` near the top (10 and 4 for the smoke test).
4. For signed-in members, add an environment variable named `TOKENS` in the Performance settings and paste the token there, not in the script.
5. **Create and run**.

## Reading the result

k6 prints a summary at the end. The lines that matter:

| Line | Pass mark |
|---|---|
| `http_req_failed` | under 1% |
| `page_load` p(95) | under 3 s |
| `api_call` p(95) | under 1.5 s |
| `video_start` p(95) | under 4 s |
| `rate_limited` | 0% (anything above means a limit was hit) |

A red cross beside a threshold means that mark was missed.

## What this test leaves out, on purpose

- **Sign-in codes.** Each request sends a real email and calls Insightly, and an address is blocked after 10 failed tries an hour.
- **Ask the Data.** Each question costs money.

## Clean up afterwards

The test writes usage rows tagged `loadtest`. Remove them in the Supabase SQL editor:

    delete from public.hub_usage where sid like 'loadtest-%';

Do this before you look at the Reporting page, or the test will show up as real visits.
