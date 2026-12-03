# Studio regression tests on Windows

Run both terminals from the project root with Node.js and npm available on PATH. The commands below use Microsoft Edge and a separate loopback port for the production test server.

In the first PowerShell terminal, build and start the server:

```powershell
npm.cmd run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm.cmd run start -- --hostname 127.0.0.1 --port 3107
```

Once the server is ready, run the suite in the second PowerShell terminal:

```powershell
$env:PLAYWRIGHT_BASE_URL = 'http://127.0.0.1:3107'
$env:PLAYWRIGHT_CHANNEL = 'msedge'
npm.cmd run test:regression
```

Stop the server with Ctrl+C in the first terminal when the suite finishes. Setting `PLAYWRIGHT_BASE_URL` lets that terminal manage the server lifecycle. In the managed Windows environment, Playwright's automatic server shutdown calls `taskkill /T /F`, which returned an access-denied error when tested on a temporary child process. The external server workflow completed with a normal test exit.
