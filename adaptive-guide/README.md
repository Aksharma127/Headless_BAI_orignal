# BAI · Live adaptive layouts

The [field guide](http://127.0.0.1:8010/) learns from topic openings by visitors who turn on personalization. The [simulator](http://127.0.0.1:8010/simulator) uses synthetic data and temporary visits. No simulator input enters the live model.

## Start and try it

Run **Start BAI.cmd** on Windows or use `python3 start.py` with Python 3.11 or newer. The launcher creates a private `.venv` and installs dependencies on first use. The initial install needs access to a package index or populated pip cache. Press Ctrl+C in the server terminal to stop it. Pass `--no-browser` to skip opening the page.

1. Open **Personalize** and choose **Enable learning**. Before opt-in the live guide creates no visitor ID and sends no interest events.
2. In the original order, open **Setup & costs**, use **Next** for **Model performance**, then **Previous** for **Setup & costs**. Take a moment to read each topic. Close the reader. After three accepted openings, your strongest topic moves up. Closing a topic does not increase its score.
3. Reload using the same browser and host. The order persists across visits and server restarts. Use **My layout → Forget me** to remove the profile from SQLite and the shared model. Do this before clearing cookies, which breaks the link to the profile.

Use the moon or sun in the header to switch between light and dark themes. Both pages share this preference in local browser storage. It is independent of learning. See [design notes](DESIGN.md) for the illustration and bundled fonts.

## What changes over time

| Evidence | Result |
| --- | --- |
| Under three openings | Shared order if available, otherwise the original order |
| Three openings in this browser | Personal ranking based on recent interests |
| Three browsers with three or more openings each | Shared starting order with one normalized vote per browser |
| Nine qualifying browsers | K-means learns up to three groups from real preference vectors |

Each new opening retains 80% of prior evidence and adds 0.2 to the chosen topic. Evidence also has a seven-day half-life. The latest 512 eligible browsers contribute to the shared order, weighted by the age of the profile. With groups available, the nearest group contributes 20% of the personal vector. When a shared order exists, the personal share starts at 85% and decays toward the shared ranking. The footer stays last.

The server recomputes the shared model when an eligible profile changes, expires or is removed. The page applies changes after the open topic closes, on reload, or when the tab becomes visible again. Other browsers pick up the updated order on their next read.

## Data and controls

The default database is `runtime/learning.sqlite3` inside the app folder. Keep the runtime folder and SQLite journals out of distribution archives. To keep data when replacing the app folder, set `BAI_DB_PATH` to a fixed writable database path outside the release. Use a separate database per site. Point instances of the same site at the same database on one host.

The browser gets a random HttpOnly, SameSite=Strict cookie scoped to `/api/live`. HTTPS requests set the Secure flag. The database holds a hash of the token, five scores, a count, the last update time and up to 16 request IDs for retries. The launcher disables access logs. No text, coordinates, IPs or raw browsing histories go into the learning database. Profiles expire after 30 days of inactivity. The next live request purges expired rows.

Shared devices can combine people's preferences. Separate browsers count independently. The guide checks for trusted clicks. The server ignores recent duplicate event IDs and openings within 600 ms of the previous accepted action. These checks reduce noise but cannot guarantee unique human visitors.

## More visitors

The default launcher listens only on 127.0.0.1. For a small test on a trusted private network, set `BAI_HOST` to the actual private IPv4 address of the host computer for that run. For example, if that machine owns 192.168.1.20, run the following in PowerShell.

```powershell
$env:BAI_HOST = "192.168.1.20"
py -3 start.py
```

Open the printed address on participating devices. The private network option uses plain HTTP. Stop that instance with Ctrl+C and launch from a fresh terminal to return to localhost. Use `BAI_PORT` to change ports.

For public use, serve the page and API on one HTTPS origin, forward the original host and scheme correctly, provide persistent storage and backups, and apply traffic limits. Review the consent text for your audience. This package targets a single site with modest traffic. No public hosting is configured.

## Connect another page

Serve `web/bai.js` and `web/learning.js` on the same origin as the page and API. Give each direct child of a vertical container a unique `data-section` value from `hero`, `features`, `pricing`, `testimonials`, `cta` or `footer`. Subsets are supported. A different vocabulary requires changing the backend and using a compatible database.

The following module illustrates the hooks. Connect them to your own controls. See `web/guide.js` for consent, event handling, retries and deferred reordering.

```js
import { createAdapter } from "/assets/bai.js";
import { liveClient } from "/assets/learning.js";

const page = createAdapter(document.querySelector("main"));
const client = liveClient();
let state = await client.read();
page.display(state.layout_order, { animate: false });

async function onExplicitConsent() {
  await client.enable();
  state = await client.read();
}

async function onTopicOpened(section) {
  if (state.enabled) state = await client.record(section);
}

function onTopicClosed() {
  page.display(state.layout_order);
}

async function onForgetMe() {
  state = await client.forget();
  page.display(state.layout_order);
}
```

The client adds the live action header and uses same-origin cookies. The [API documentation](http://127.0.0.1:8010/docs) describes the live routes under `/api/live`. The earlier `/api/layout`, `/api/ingest` and `/api/sync` routes remain isolated stateless tools.

## Verify

After the first launch, run these commands in PowerShell. Tests use isolated temporary databases.

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest -q
```

Run `python evaluate.py` for a separate synthetic benchmark. It holds out 72 of 360 simulated visits and predicts the seventh click from the first six. Those results do not measure live visitors.
