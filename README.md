<h1 align="center"><img src="browser/ui/mark.svg" width="32" height="32" alt=""> BAI Browser</h1>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-yellow.svg" alt="License: MIT"></a>
</p>

<p align="center">
  <strong>Find the section you came for.</strong><br>
  BAI is a Windows browser that brings relevant sections higher on the page.<br>
  You choose which sites can adapt to your searches and reading habits.
</p>

<p align="center">
  <a href="https://github.com/Aksharma127/Headless_BAI_orignal/releases/download/v1.0.1/BAI-Browser-1.0.1-Windows-x64-Setup.exe"><strong>Download for Windows x64</strong></a>
  &nbsp; · &nbsp;
  <a href="https://github.com/Aksharma127/Headless_BAI_orignal/releases/download/v1.0.1/BAI-Browser-1.0.1-Windows-x64-Portable.zip">Portable ZIP</a>
  &nbsp; · &nbsp;
  <a href="https://github.com/Aksharma127/Headless_BAI_orignal/releases/tag/v1.0.1">Release notes · v1.0.1</a>
  &nbsp; · &nbsp;
  <a href="#build-from-source">Build from source</a>
</p>

![Illustration of four results. Setting the focus to Foundation moves Foundation press releases from fourth to first. The other three items keep their relative order.](docs/assets/search-focus.svg)

Looking for a press announcement among dozens of Python releases? Set **Search focus** to `Foundation`. On a compatible results page, BAI can move the announcement above the version numbers. Choose **Original** to put the page back.

> [!IMPORTANT]
> **v1.0.1 is the first public release.** The builds are unsigned and the browser has not had a security audit. Explore public pages with BAI. Keep banking, payments, private messages, and sensitive sign-ins in your regular browser.

## Get started

Use Windows 10 or 11 on x64 with the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/) and [.NET Framework 4.6.2 or later](https://dotnet.microsoft.com/en-us/download/dotnet-framework).

| Download | How to run it |
| --- | --- |
| [Windows installer](https://github.com/Aksharma127/Headless_BAI_orignal/releases/download/v1.0.1/BAI-Browser-1.0.1-Windows-x64-Setup.exe) | Run the setup EXE. Open **BAI Browser** from the Start menu. It installs for your Windows account. |
| [Portable edition](https://github.com/Aksharma127/Headless_BAI_orignal/releases/download/v1.0.1/BAI-Browser-1.0.1-Windows-x64-Portable.zip) | Extract the entire ZIP, then open **BAI Browser.exe**. Keep the DLLs and `ui` folder next to it. |

Both editions save data on your PC and run without a BAI server, Python, or an API key.

<details>
<summary><strong>Verify a download with PowerShell</strong></summary>

Open PowerShell in the download folder. Run the command for the file you downloaded and compare its hash with the matching filename in [SHA256SUMS.txt](https://github.com/Aksharma127/Headless_BAI_orignal/releases/download/v1.0.1/SHA256SUMS.txt).

```powershell
Get-FileHash .\BAI-Browser-1.0.1-Windows-x64-Setup.exe -Algorithm SHA256
Get-FileHash .\BAI-Browser-1.0.1-Windows-x64-Portable.zip -Algorithm SHA256
```

</details>

### Try it on Python.org

1. In BAI, open [Python.org's results for “release”](https://www.python.org/search/?q=release).
2. Click **Adapt** in the toolbar, then **Enable for this site**.
3. Replace the text in **Search focus** with `Foundation` and press **Enter**.
4. Click a heading in the side panel to jump to it. Switch between **Original** and **Adapted** to compare.

The diagram shows a simplified example. Live results change, so try a word from another heading if the Foundation result is missing.

## What changes on a website

| Page structure | What BAI can do |
| --- | --- |
| A list or grid of compatible cards | Bring matching cards forward in one group and highlight the strongest heading. |
| An article with headings | Highlight a match and offer jump links without moving paragraphs. |
| A page without recognizable headings or relevant matches | Keep the original order. You can change the focus or try another page. |

BAI uses CSS to change the visual order. Keyboard navigation and screen readers may still follow the underlying document order. Choose **Original** if the two sequences make navigation difficult.

This release focuses on public web pages. Browser extensions and some sign-in and pop-up flows are unsupported.

## Who handles a search?

**The search engine ranks pages across the web. BAI ranks sections within the page you open.** You can skip the search engine entirely by opening a URL and entering a focus in the Adapt panel.

| Step | Who handles it | What happens |
| --- | --- | --- |
| Find websites | Google, Bing, or DuckDuckGo | BAI opens a normal search URL. The provider receives the query and chooses the results and their initial order. No search API key is needed. |
| Load the page | The website and [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) | The site supplies the content and layout. WebView2 runs the site's scripts and draws the page inside BAI. |
| Adapt the view | BAI on your PC | On sites you enable, BAI scores headings, highlights a match, and can move existing cards. It can only work with content the site has loaded. |

BAI learns separately for each enabled site on this PC. It needs no cloud AI service or shared database. What you read on one site cannot boost a heading on another, though your current search can follow you when you open a result in the same tab.

## How BAI chooses what comes first

**Your current search wins.** BAI looks for words in headings that match your browser search, a search term in the URL, or a focus you enter in the Adapt panel. Editing the focus does not send another query to a search engine.

**Past reading helps break ties.** After two qualifying interactions on a site, BAI starts using what it has learned there. A click on a section counts four times as much as a reading signal. BAI estimates reading by checking which heading stays near the upper middle of the active view for about seven seconds.

New signals normally take effect on the next page. To try them now, clear **Search focus**, press **Enter**, and choose **Apply latest learning**.

<details>
<summary><strong>Ranking algorithm, limits, and a worked example</strong></summary>

The [ranking model](browser/ui/model.js) runs locally and matches words. It can miss synonyms. For example, searching for `cost` may miss a heading called `Pricing`.

- **Match.** BAI normalizes text, drops common words and numeric-only terms, and keeps up to 16 distinct terms per heading or query. Each shared term adds 5 points.
- **Learn.** Each term in the heading of a clicked section gains 1 point. A reading signal adds 0.25. Previous weights shrink by 6% per accepted signal and halve over seven days. The profile keeps the 160 highest-weight term identifiers per site.
- **Rank.** After two signals, BAI sums the heading's decayed term weights and divides by the square root of its term count. It ignores a bonus of 0.14 or less and caps the bonus at 3. Equal scores keep the original page order.

**Example.** A heading matching `Foundation` earns at least 5 points. A frequently visited heading with no matching words can earn at most 3. You can change tasks without resetting your preferences.

The [page script](browser/ui/site.js) checks up to 72 eligible headings in the top-level document and selects the largest compatible group of neighboring cards. The [side panel](browser/ui/browser.js) shows up to eight headings. BAI excludes groups inside tables and ordered lists. It also checks for sensitive pages, but those checks can miss some sites.

</details>

## Privacy and controls

Learning starts **off**. Permission applies to one origin (protocol, hostname, and port). Enabling `https://www.python.org` leaves `https://docs.python.org` off.

| Control | What it changes |
| --- | --- |
| **Original** | Restores this page and pauses learning in this tab. Saved preferences remain available. |
| **Turn off and forget this site** | Removes that origin's learned weights and permission. Bookmarks and site cookies remain. |
| **History → Clear this list** | Clears the recent pages shown in this window. WebView2 keeps its own browsing data. |

Web searches go to your chosen provider (Google by default, Bing or DuckDuckGo under **Customize**). BAI holds the search focus in tab memory for about 30 minutes. Search URLs may remain in history. Sites can observe layout changes and may infer your interests.

<details>
<summary><strong>Where data lives on Windows</strong></summary>

| Location | Contents |
| --- | --- |
| `%LOCALAPPDATA%\BAI Browser\Interface` | Browser preferences, bookmarks, shortcuts, site permissions, and topic weights |
| `%LOCALAPPDATA%\BAI Browser\Sites` | WebView2 website data, including cookies, cache, and potentially browsing records |

The learning profile stores compact identifiers derived from heading words and their weights. These identifiers are not encrypted. The adaptation script does not read typed form values or inspect content inside frames.

For a separate test profile, launch `& '.\BAI Browser.exe' --test-profile` in PowerShell. This creates a new folder under the Windows temporary directory. The browser leaves it there after closing.

</details>

## Build from source

The desktop app uses **C#**, **Windows Forms**, **WebView2**, and **JavaScript**. For the current `main` branch, use PowerShell on Windows with Git and Node.js 24. The build script downloads and verifies a pinned WebView2 SDK from NuGet.

```powershell
git clone --depth 1 --sparse https://github.com/Aksharma127/Headless_BAI_orignal.git BAI
git -C BAI sparse-checkout set browser
Set-Location .\BAI\browser
node --test tests.mjs
.\build.ps1
& '.\BAI Browser.exe'
```

For the [first release source](https://github.com/Aksharma127/Headless_BAI_orignal/tree/v1.0.1/browser), add `--branch v1.0.1` to the clone command. Close the app before rebuilding. Run `.\package.ps1` to create the installer, portable ZIP, and checksums under `dist\`.

### Inside the browser

The Windows host runs the browser interface and websites in separate WebView2 environments. On an enabled page, the page script reports headings and interaction signals. The browser ranks them locally and sends back the order and highlight instructions. The page receives no copy of your saved topic weights.

| Start here | What to look for |
| --- | --- |
| [Windows host](browser/Browser.cs) | Tabs, navigation, and checks on messages from pages |
| [Browser interface](browser/ui/browser.js) | Per-site permissions, tab focus, bookmarks, history, and the Adapt panel |
| [Page adapter](browser/ui/site.js) | Heading discovery, reading and click signals, layout checks, and restoration |
| [Ranking model](browser/ui/model.js) · [Tests](browser/tests.mjs) | Query matching, learning, decay, and the rules that keep ties stable |
| [Build](browser/build.ps1) · [Packaging](browser/package.ps1) · [Release workflow](.github/workflows/browser-release.yml) | SDK verification, installer creation, and checks that both downloads contain identical app files |

[![Windows package checks](https://github.com/Aksharma127/Headless_BAI_orignal/actions/workflows/browser-release.yml/badge.svg?branch=main)](https://github.com/Aksharma127/Headless_BAI_orignal/actions/workflows/browser-release.yml)

The [v1.0.1 workflow](https://github.com/Aksharma127/Headless_BAI_orignal/actions/runs/52754200263) ran 10 browser tests, installed the EXE on a Windows runner, extracted the portable ZIP, and compared both sets of app files with the build output.

<details>
<summary><strong>Troubleshooting</strong></summary>

- **The portable app won't start.** Extract the entire archive first. Check that the `ui` folder and all three DLLs sit beside the EXE, and that the WebView2 Runtime is installed.
- **A page stays in the same order.** Open **Adapt** on that exact site. Try a word from a visible heading. An article may support jump links only, and the best match may already be first.
- **A previous topic keeps winning.** Clear **Search focus**, press **Enter**, and try **Apply latest learning**. To start over on that site, choose **Turn off and forget this site**.
- **The build cannot replace the EXE.** Close the copy running from your build folder before running the script again.

See the [browser guide](browser/README.md#keyboard-shortcuts) for keyboard shortcuts and build options.

</details>

## Project background

**BAI** stands for **Behavior-Adaptive Interface**. [Akshit Sharma](https://github.com/Aksharma127) started it as a final-year engineering project. Two related projects live alongside the browser.

- [Adaptive guide and simulator](adaptive-guide/README.md) — A separate FastAPI and SQLite app. The guide learns from readers who opt in. The simulator uses synthetic visits. Neither feeds the desktop browser.
- [Original Headless BAI project](bai-final-year/) — The earlier backend, demo website, and [research documentation](bai-final-year/docs/ARCHITECTURE.md).

## Help improve the next release

[Report a page that behaves unexpectedly](https://github.com/Aksharma127/Headless_BAI_orignal/issues/new). Include your BAI version, a public URL without personal query parameters, the focus you tried, and what changed between **Original** and **Adapted**. Leave out personal data and account screenshots.

## License

Akshit Sharma releases BAI's original code and documentation under the [MIT License](LICENSE). You can use, change, and redistribute them, including commercially. Keep the copyright and permission notices with copies or substantial portions.

Third-party components retain their own terms. The [browser credits](browser/DESIGN.md) and [guide credits](adaptive-guide/DESIGN.md) cover fonts, icons, and artwork. The [archived Chromium files](patch_backup/) retain their [upstream license](docs/licenses/Chromium.txt). The Windows downloads include Microsoft's WebView2 license and notices.
