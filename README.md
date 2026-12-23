# Patient risk scoring

Fetches all patients from the DemoMed assessment API, scores them, and builds the three alert lists.

## Run

Requires Node 20.6+. No dependencies.

    cp .env.example .env    # then put your API key in .env
    npm test
    npm start               # dry run, writes results.json
    npm run submit          # uses 1 of 3 attempts

## Decisions

- A patient with an invalid field is still scored on the valid fields and listed in `data_quality_issues`.
- Numeric strings such as "45" are accepted as numbers.
- Temperatures between 99.5 and 99.6 count as normal.
- The fetcher fails loudly instead of scoring a partial list.
- Submission is never retried automatically, because attempts are limited.

## How I verified this

Automated tests cover scoring boundaries, mixed blood pressure stages, invalid values,
retries, pagination and single-shot submission (mocked API).

TODO (fill in after doing it):
- Patients I scored by hand from results.json:
- Edge cases I tried:
- What I would test next:

## AI usage

Claude wrote the initial scoring module, API client, tests and this README draft.

TODO: one thing the AI got wrong or that I changed, and how I noticed. (One candidate to confirm: the first
files arrived without the src/ and test/ folders, so the test imports did not match the layout.)
