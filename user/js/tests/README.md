# Persistence test harness

`persistence.test.js` is a manual browser test for Phase 3.3. It uses a temporary `window.localStorage` replacement and the real data service with HTTP JSON fetches.

Run it from a browser module context after serving `user/user.html` over a local HTTP server. It is not loaded automatically by the application.

The harness checks first launch, reload preservation, missing-key initialization, malformed data preservation, reset behavior, unrelated-key preservation, empty datasets, and record lookup preparation.
