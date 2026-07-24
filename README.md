# Page Pulse

A small tool that audits any public URL and returns a quick health readout: HTTP status,
response time, page title, meta description, heading structure, image alt-text gaps, and
an approximate word count.

Built for the Digital Heroes SDE internship task (Role 03, Task A + B).

## Stack

- **Backend:** Node.js + Express
- **HTML parsing:** [cheerio](https://cheerio.js.org/) (jQuery-like server-side DOM parsing)
- **Frontend:** Plain HTML/CSS/JS — no framework, no build step
- **Tests:** Jest

## Setup

```bash
npm install
npm start        # runs on http://localhost:3000
```

Open `http://localhost:3000` in a browser, paste a URL, click "Run audit."

To run the tests:

```bash
npm test
```

## API contract

### `POST /api/audit`

**Request body**

```json
{ "url": "https://example.com" }
```

**Success response — `200 OK`**

```json
{
  "ok": true,
  "report": {
    "url": "https://example.com/",
    "httpStatus": 200,
    "responseTimeMs": 186,
    "title": "Example Domain",
    "metaDescription": null,
    "h1Count": 1,
    "totalImages": 0,
    "imagesMissingAlt": 0,
    "wordCount": 28
  }
}
```

**Error response — `4xx` / `5xx`**

```json
{ "ok": false, "code": "INVALID_URL", "error": "That is not a valid URL." }
```

| `code`         | HTTP status | When it happens                                      |
|----------------|-------------|-------------------------------------------------------|
| `INVALID_URL`  | 400         | Missing URL, or not a valid `http(s)://` address       |
| `TIMEOUT`      | 504         | The target page didn't respond within 8 seconds        |
| `NOT_HTML`     | 422         | The response's `Content-Type` isn't `text/html`         |
| `FETCH_FAILED` | 502         | DNS failure, connection refused, or other network error |
| `INTERNAL_ERROR` | 500       | Anything unexpected — the server never crashes on it   |

Note: a page that returns a non-2xx status (say, a 404) but is still valid HTML is **not**
treated as an error — its actual `httpStatus` is reported in a normal success response,
since "this page 404s" is itself a useful audit finding.

## Design decisions

**1. Fetch logic lives in `lib/audit.js`, separate from the Express layer in `server.js`.**
The audit function takes a URL string and returns a plain report object or throws a typed
`AuditError` — it doesn't know anything about HTTP requests/responses. That's what makes it
possible to unit-test the parsing and error logic directly (see `tests/audit.test.js`)
without spinning up a server or hitting the network.

**2. Errors are a typed `AuditError` class with a `code` and a `status`, not raw exceptions.**
Four distinct failure modes (bad input, timeout, wrong content type, network failure) each
need a different HTTP status and a message the frontend can show as-is. A single `AuditError`
class with fields for both keeps `server.js`'s catch block to a few lines and keeps the
error taxonomy in one place instead of scattered `if` checks.

**3. Every fetch has a hard 8-second timeout via `AbortController`.**
Without it, one slow or hanging target page would tie up a request indefinitely. Eight
seconds is generous enough for a normal page load but short enough that the tool stays
responsive when someone pastes in a URL that's dead or extremely slow.

## What I'd change with another day

The word count is a rough `body.innerText` split on whitespace — it doesn't exclude `<script>`
or `<nav>`/boilerplate text, so it overcounts on JS-heavy or nav-heavy pages. With more time
I'd strip out non-content elements (nav, footer, script, style) before counting, and possibly
add a "readable content" heuristic similar to Readability.js.

## AI usage disclosure

I used AI to scaffold the initial Express + cheerio structure and the error-handling taxonomy,
then rewrote the timeout handling, the alt-text/word-count logic, and the frontend design
myself, and added the test cases for the failure paths after checking they actually failed
without the corresponding error handling.
