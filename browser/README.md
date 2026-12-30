# BAI Browser for Windows

[Download BAI Browser](https://github.com/Aksharma127/Headless_BAI_orignal/releases/latest). Run **Setup.exe** for a per-user installation, or extract the whole portable ZIP and run **BAI Browser.exe** from the extracted folder. Keep the UI folder and the three DLLs next to it. This unsigned x64 Windows prototype uses the installed Microsoft Edge WebView2 Runtime and .NET Framework. There is no separate server to start. The earlier BAI field guide and simulator are independent projects.

## Try adapting a real page

1. Open [Python.org search results for release](https://www.python.org/search/?q=release) in BAI. Select **Adapt** in the toolbar and then **Enable for this site**.
2. The search focus comes from the URL. Try replacing it with **Foundation** and press Enter. BAI can bring a matching result to the top if that result is present. Select a heading in the side panel to jump to it.
3. Choose **Original** to restore the publisher's visual order and pause local learning in that tab. Choose **Adapted** to reapply it.
4. Open and read sections on the site. BAI learns recurring topics after two qualifying signals. New pages use the latest scores. **Apply latest learning** updates the current page without a reload. Clearing the focus lets the reading history determine the order.
5. **Turn off and forget this site** removes the topic weights and disables adaptation for that origin. The settings menu also lists enabled sites.

## What changes

BAI recognizes ordinary headings and repeated content cards. It can change the visual order of one compatible group at a time, highlight the best heading, and offer jumps in the sidebar. It preserves the underlying document order, so keyboard and screen reader order can differ from the visual layout. Navigation controls stay in place. On unsupported pages, it may only offer highlights or leave the page unchanged. Ordered lists, complex grids, frames, canvas content, and many custom apps are outside this first pass. Use Original if a site looks wrong.

This version uses word matching and weighted local history. A direct query match outweighs older interests. A click counts four times as much as a heading near the center of the active view for about seven seconds. Reading time is a rough estimate. Scores decay with a seven-day half-life and by six percent per new signal. Up to 160 topic identifiers are retained per enabled origin. They are derived from words in headings. They are not encrypted. BAI uses no hosted language model.

## Data and limitations

- Website adaptation starts off. Permission covers the exact scheme, hostname and port. The browser does not import your normal browser profile. This browser and the original guide have independent learning controls.
- The browser uses searches submitted through its own search boxes and common search parameters on enabled sites. The focus is held in tab memory for about 30 minutes. Searching the web sends the query to the selected provider. Typing a focus in the Adapt panel does not run a web search. A site may infer interests by observing the modified layout. Headings, clicks and reading time are processed on the device. BAI does not inspect typed form values.
- Bookmarks, shortcuts, permissions and topic weights live under `%LOCALAPPDATA%\BAI Browser\Interface`. WebView2 stores ordinary site data, cookies, cache and potentially browsing records under `%LOCALAPPDATA%\BAI Browser\Sites`. History in BAI's sidebar lists recent pages for the current window. Clearing that list or forgetting a site does not delete site cookies, bookmarks, downloads or WebView2 data.
- Use this prototype for ordinary public pages. Avoid sensitive accounts, private messages, checkout and banking. Automatic page exclusions are best effort. Websites can supply misleading headings and signals. Some sign-ins, external protocols, popup workflows and extensions are unsupported. BAI has not undergone a browser security audit.
- The default search provider is Google. Bing and DuckDuckGo are available under **Customize**. Starter shortcuts are editable. Page visits do not change your system's default browser.

## Keyboard shortcuts

| Action | Keys |
| --- | --- |
| Address bar | Ctrl+L |
| New or close tab | Ctrl+T or Ctrl+W |
| Reopen closed page | Ctrl+Shift+T |
| Cycle tabs | Ctrl+Tab or Ctrl+Shift+Tab |
| Back or forward | Alt+Left or Alt+Right |
| Bookmark page | Ctrl+D |
| Bookmarks or history | Ctrl+Shift+O or Ctrl+H |
| Downloads while browsing | Ctrl+J |

## Build and tests

From the repository's `browser` directory, run `.\package.ps1` to build the Windows installer, portable ZIP and SHA-256 file under `dist`. It verifies the pinned Inno Setup download before using the portable compiler. To use an existing compiler, pass `-Compiler` with the path to ISCC.exe. The release workflow expects a tag such as `v1.0.0` matching the first three components of the assembly version in Browser.cs.

Close the executable before rebuilding. Run `.\build.ps1` from PowerShell. The build downloads the pinned WebView2 SDK from NuGet, verifies the archive, then compiles with the Windows .NET Framework compiler. Run `node --test tests.mjs` with Node 22 or newer for the local model tests. The optional `--test-profile` launch flag creates a separate profile under the Windows temporary folder. It is intended for checks only and does not automatically erase data.

The host separates the local shell from website views, validates shell messages by source, disables native host objects, and sends only layout instructions back to the web content. See [Microsoft's WebView2 security guidance](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/security) and [page scripting documentation](https://learn.microsoft.com/en-us/microsoft-edge/webview2/how-to/javascript). The SDK notices are included beside the executable. The [asset notes](DESIGN.md) document the original wallpaper and third-party credits.
