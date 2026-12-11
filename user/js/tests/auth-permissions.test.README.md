# Authentication and permissions test harness

Run from a terminal after the project is on a Node environment:

`node user/js/tests/auth-permissions.test.mjs`

The script uses a temporary in-memory localStorage implementation and verifies:

- Empty and incorrect credentials.
- User and Admin credential recognition.
- Session creation without a password.
- Logout and unrelated-key preservation.
- Malformed session rejection and preservation.
- The exact User permission matrix.

The script does not replace browser testing for redirects, login form rendering, or refresh behavior.
