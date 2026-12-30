using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: System.Reflection.AssemblyTitle("BAI Browser")]
[assembly: System.Reflection.AssemblyProduct("BAI Browser")]
[assembly: System.Reflection.AssemblyVersion("1.0.0.0")]

sealed class Browser : Form
{
    const string ShellUrl = "https://bai-ui.invalid/browser.html";
    readonly string profile;
    readonly string caption;
    readonly WebView2 shell = new WebView2();
    readonly List<Tab> tabs = new List<Tab>();
    readonly Stack<string> closed = new Stack<string>();
    readonly JavaScriptSerializer json = new JavaScriptSerializer();
    readonly string observer = File.ReadAllText(Path.Combine(Application.StartupPath,"ui","site.js"));
    Task<CoreWebView2Environment> webEnvironment;
    int active = -1, counter, top = 86, side;
    bool ready, exiting;
    class Tab {
        public int Id;
        public string Title = "New tab", Url = "";
        public bool Home = true, Loading;
        public ulong Navigation;
        public WebView2 View;
        public string Watching = "";
        public DateTime LastSample;
        public CoreWebView2 Core { get { return View == null ? null : View.CoreWebView2; } }
    }
    Tab Current { get { return tabs.Find(t => t.Id == active); } }

    [STAThread]
    static void Main(string[] args) {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        var data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "BAI Browser");
        if (args.Contains("--test-profile")) data = Path.Combine(Path.GetTempPath(), "BAI-Check-" + Guid.NewGuid().ToString("N"));
        Application.Run(new Browser(data));
    }

    Browser(string folder) {
        profile = folder;
        caption = Path.GetFileName(folder).StartsWith("BAI-Check-") ? "BAI Test Window" : "BAI Browser";
        Text = caption;
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        FormBorderStyle = FormBorderStyle.None;
        BackColor = Color.FromArgb(219, 226, 236);
        StartPosition = FormStartPosition.CenterScreen;
        var area = Screen.PrimaryScreen.WorkingArea;
        Size = new Size(Math.Min(1390, area.Width - 70), Math.Min(875, area.Height - 64));
        MinimumSize = new Size(690, 450);
        Padding = new Padding(4);
        shell.Dock = DockStyle.Fill;
        shell.DefaultBackgroundColor = Color.FromArgb(26, 54, 79);
        Controls.Add(shell);
        Shown += Initialize;
        FormClosing += (s,e) => { exiting = true; };
        Resize += (s,e) => {
            Padding = new Padding(WindowState == FormWindowState.Maximized ? 0 : 4);
            LayoutViews();
            if (ready) Send(new { type = "window", maximized = WindowState == FormWindowState.Maximized });
        };
    }

    // Retain the Windows resize handles and snap behavior around a custom tab strip.
    protected override CreateParams CreateParams {
        get {
            var p = base.CreateParams;
            p.Style |= 0x40000 | 0x20000 | 0x10000 | 0x80000;
            return p;
        }
    }
    [DllImport("user32.dll")] static extern bool ReleaseCapture();
    [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr h, int msg, IntPtr w, IntPtr l);
    protected override void WndProc(ref Message msg) {
        if (msg.Msg == 0x83) { msg.Result = IntPtr.Zero; return; }
        base.WndProc(ref msg);
        if (msg.Msg != 0x84 || WindowState != FormWindowState.Normal) return;
        var p = PointToClient(Cursor.Position);
        bool left = p.X < 5, right = p.X >= Width-5;
        int edge = p.Y < 5 ? (left ? 13 : right ? 14 : 12)
            : p.Y >= Height-5 ? (left ? 16 : right ? 17 : 15) : left ? 10 : right ? 11 : 0;
        if (edge > 0) msg.Result = (IntPtr)edge;
    }
    void Maximize() {
        var screen = Screen.FromControl(this);
        var r = screen.WorkingArea;
        r.Offset(-screen.Bounds.X, -screen.Bounds.Y);
        MaximizedBounds = r;
        WindowState = WindowState == FormWindowState.Maximized ? FormWindowState.Normal : FormWindowState.Maximized;
    }

    async void Initialize(object sender, EventArgs e) {
        try {
            // The privileged local UI and untrusted websites never share an environment.
            var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(profile, "Interface"));
            if (exiting) return;
            await shell.EnsureCoreWebView2Async(env);
            if (exiting) return;
            var ui = shell.CoreWebView2;
            shell.AllowExternalDrop = false;
            ui.Settings.AreHostObjectsAllowed = false;
            ui.Settings.AreDevToolsEnabled = false;
            ui.Settings.IsZoomControlEnabled = false;
            ui.Settings.IsPinchZoomEnabled = false;
            ui.Settings.AreBrowserAcceleratorKeysEnabled = false;
            ui.Settings.AreDefaultContextMenusEnabled = false;
            ui.Settings.IsStatusBarEnabled = false;
            ui.SetVirtualHostNameToFolderMapping("bai-ui.invalid", Path.Combine(Application.StartupPath,"ui"), CoreWebView2HostResourceAccessKind.Deny);
            ui.NavigationStarting += (s,a) => { a.Cancel = a.Uri != ShellUrl; };
            ui.NewWindowRequested += (s,a) => { a.Handled = true; };
            ui.WebMessageReceived += OnMessage;
            ui.Navigate(ShellUrl);
        } catch (Exception ex) {
            if (exiting) return;
            MessageBox.Show("BAI needs the Microsoft Edge WebView2 Runtime and a writable profile.\n\n" + ex.Message, "BAI Browser");
            Close();
        }
    }

    void Send(object payload) {
        if (!exiting && ready && shell.CoreWebView2.Source == ShellUrl)
            shell.CoreWebView2.PostWebMessageAsJson(json.Serialize(payload));
    }
    void Snapshot() {
        if (exiting) return;
        var tab = Current;
        if (tab == null) return;
        Text = (tab.Home ? "New tab" : tab.Title) + " - " + caption;
        Send(new {
            type = "state", active, maximized = WindowState == FormWindowState.Maximized,
            tabs = tabs.Select(t => new {
                id=t.Id, title=t.Home ? "New tab" : t.Title, url=t.Home ? "" : t.Url,
                loading=t.Loading && !t.Home, home=t.Home,
                back=!t.Home, forward=t.Home ? t.View != null : t.Core != null && t.Core.CanGoForward
            }).ToArray()
        });
    }
    void LayoutViews() {
        if (exiting || WindowState == FormWindowState.Minimized) return;
        foreach (Tab tab in tabs) {
            if (tab.View == null) continue;
            bool show = tab.Id == active && !tab.Home && tab.Core != null;
            if (show) {
                tab.View.Bounds = new Rectangle(shell.Left, shell.Top + top,
                    Math.Max(1,shell.Width - side), Math.Max(1,shell.Height - top));
                tab.View.BringToFront();
            }
            tab.View.Visible = show;
        }
    }
    void FocusUI(string action) {
        shell.Focus();
        Send(new {type="action", action});
    }
    void SelectTab(Tab tab, bool focus) {
        if (tab == null) return;
        active = tab.Id;
        LayoutViews();
        Snapshot();
        if (!focus) return;
        if (tab.Home) FocusUI("address");
        else if (tab.View != null) tab.View.Focus();
    }
    void Add(string url = "") {
        var tab = new Tab {Id = ++counter};
        tabs.Add(tab);
        SelectTab(tab, url == "" && tabs.Count > 1);
        if (url.Length > 0) Navigate(tab, url);
    }
    void Remove(Tab tab) {
        if (tab == null) return;
        int index = tabs.IndexOf(tab);
        if (index < 0) return;
        if (tabs.Count == 1) { Close(); return; }
        if (tab.Url != "") closed.Push(tab.Url);
        tabs.Remove(tab);
        if (tab.View != null) tab.View.Dispose();
        if (active == tab.Id) SelectTab(tabs[Math.Min(index, tabs.Count - 1)], true);
        else Snapshot();
    }
    void Home(Tab tab) {
        if (tab.Watching != "") SiteCommand(tab,new Command{cmd="detach",url=tab.Url});
        tab.Home = true;
        if (tab.Core != null) { tab.Core.IsMuted = true; if (tab.Loading) tab.Core.Stop(); }
        SelectTab(tab, true);
    }
    void Back(Tab tab) {
        if (tab.Home) return;
        if (tab.Core != null && tab.Core.CanGoBack) tab.Core.GoBack();
        else Home(tab);
    }
    void Forward(Tab tab) {
        if (tab.Home && tab.View != null) {
            tab.Home = false;
            if (tab.Core != null) tab.Core.IsMuted = false;
            SelectTab(tab, true);
        } else if (tab.Core != null && tab.Core.CanGoForward) tab.Core.GoForward();
    }

    static bool WebUrl(string value) {
        Uri u;
        return !String.IsNullOrEmpty(value) && value.Length <= 16384 &&
            Uri.TryCreate(value, UriKind.Absolute, out u) &&
            (u.Scheme == "https" || u.Scheme == "http") && u.UserInfo.Length == 0 &&
            u.HostNameType != UriHostNameType.Unknown && u.Host != "bai-ui.invalid";
    }
    bool Live(Tab tab, WebView2 view) {
        return !exiting && tabs.Contains(tab) && tab.View == view && !view.IsDisposed;
    }
    async void Navigate(Tab tab, string url) {
        if (tab == null || !WebUrl(url)) { Send(new {type="error", message="Enter a valid HTTP or HTTPS address."}); return; }
        if (tab.Home && tab.View != null) { tab.View.Dispose(); tab.View = null; }
        tab.Home = false;
        tab.Loading = true;
        tab.Url = url;
        tab.Title = new Uri(url).IdnHost;
        Snapshot();
        if (tab.View != null) {
            if (tab.Core != null) { tab.Core.Navigate(url); tab.View.Focus(); }
            return;
        }
        var view = new WebView2 { Visible = false };
        tab.View = view;
        Controls.Add(view);
        try {
            if (webEnvironment == null) webEnvironment = CoreWebView2Environment.CreateAsync(null,Path.Combine(profile,"Sites"));
            var env = await webEnvironment;
            if (!Live(tab,view)) return;
            await view.EnsureCoreWebView2Async(env);
            if (!Live(tab,view)) return;
            Connect(tab,view);
            LayoutViews();
            if (!tab.Home) {
                view.CoreWebView2.Navigate(tab.Url);
                if (tab.Id == active) view.Focus();
            }
        } catch(Exception ex) {
            if (!Live(tab,view)) return;
            tab.View = null;
            view.Dispose();
            if (webEnvironment != null && webEnvironment.IsFaulted) webEnvironment = null;
            tab.Home = true; tab.Loading = false;
            Snapshot();
            Send(new {type="error",message="Unable to open this tab. " + ex.Message});
        }
    }

    void Connect(Tab tab, WebView2 view) {
        var core = view.CoreWebView2;
        view.AllowExternalDrop = false;
        // A website has no command channel. Its only possible output is a bounded
        // sample from the exact top-level page currently selected for adaptation.
        core.Settings.IsWebMessageEnabled = true;
        core.Settings.AreHostObjectsAllowed = false;
        core.WebMessageReceived += (s,e) => {
            if (!Live(tab,view) || tab != Current || tab.Home || tab.Loading ||
                tab.Watching == "" || e.Source != tab.Watching || core.Source != tab.Watching) return;
            var now = DateTime.UtcNow;
            if ((now - tab.LastSample).TotalMilliseconds < 50) return;
            var raw = e.WebMessageAsJson;
            if (raw.Length > 30000) return;
            tab.LastSample = now;
            Send(new {type="sample",id=tab.Id,url=e.Source,raw});
        };
        core.Settings.IsPasswordAutosaveEnabled = false;
        core.Settings.IsGeneralAutofillEnabled = false;
        core.LaunchingExternalUriScheme += (s,e) => { e.Cancel = true; };
        core.NewWindowRequested += (s,e) => {
            e.Handled = true;
            var target = e.Uri;
            if (e.IsUserInitiated && WebUrl(target))
                BeginInvoke(new Action(() => {if (Live(tab,view)) Add(target);}));
        };
        core.NavigationStarting += (s,e) => {
            if (!WebUrl(e.Uri)) { e.Cancel = true; return; }
            tab.Watching = "";
            tab.Navigation = e.NavigationId;
            tab.Loading = true;
            Snapshot();
        };
        core.SourceChanged += (s,e) => {
            if (WebUrl(core.Source)) tab.Url = core.Source;
            if (tab.Watching != tab.Url) tab.Watching = "";
            Snapshot();
        };
        core.DocumentTitleChanged += (s,e) => {
            var title = core.DocumentTitle;
            if (!String.IsNullOrWhiteSpace(title)) tab.Title = title.Substring(0,Math.Min(160,title.Length));
            Snapshot();
        };
        core.HistoryChanged += (s,e) => Snapshot();
        core.NavigationCompleted += (s,e) => {
            if (e.NavigationId != tab.Navigation || !Live(tab,view)) return;
            tab.Loading = false;
            if (WebUrl(core.Source)) tab.Url = core.Source;
            Snapshot();
            if (e.IsSuccess && e.HttpStatusCode >= 200 && e.HttpStatusCode < 400 && !tab.Home && WebUrl(core.Source))
                Send(new {type="visit",url=tab.Url,title=tab.Title});
        };
        view.KeyDown += (s,e) => {
            var key = e.KeyData;
            string name = null;
            if (key == (Keys.Control | Keys.L) || key == (Keys.Control | Keys.K) || key == Keys.F6 || key == (Keys.Alt | Keys.D)) name = "address";
            else if (key == (Keys.Control | Keys.T)) name = "new";
            else if (key == (Keys.Control | Keys.W) || key == (Keys.Control | Keys.F4)) name = "closeTab";
            else if (key == (Keys.Control | Keys.Shift | Keys.T)) name = "reopen";
            else if (key == (Keys.Control | Keys.D)) name = "bookmark";
            else if (key == (Keys.Control | Keys.H)) name = "history";
            else if (key == (Keys.Control | Keys.Shift | Keys.O)) name = "bookmarks";
            else if (key == (Keys.Control | Keys.J)) name = "downloads";
            else if (key == (Keys.Control | Keys.Tab)) name = "next";
            else if (key == (Keys.Control | Keys.Shift | Keys.Tab)) name = "previous";
            else if (key == (Keys.Alt | Keys.Left)) name = "back";
            else if (key == (Keys.Alt | Keys.Right)) name = "forward";
            else if (key == (Keys.Alt | Keys.Home)) name = "home";
            else if (e.Modifiers == Keys.Control && e.KeyCode >= Keys.D1 && e.KeyCode <= Keys.D9)
                name = "tab" + (e.KeyCode - Keys.D0);
            if (name == null) return;
            e.Handled = true;
            BeginInvoke(new Action(() => {
                if (Live(tab,view) && tab == Current) FocusUI(name);
            }));
        };
    }
    async void SiteCommand(Tab tab, Command cmd) {
        if (tab == null || tab.Core == null || tab.Home || tab.Loading ||
            !WebUrl(cmd.url) || cmd.url != tab.Core.Source || cmd.url != tab.Url) return;
        var view = tab.View;
        string call;
        if (cmd.cmd == "watch") {
            tab.Watching = cmd.url;
            tab.LastSample = DateTime.MinValue;
            call = observer;
        } else {
            if (cmd.cmd == "detach") tab.Watching = "";
            else if (tab.Watching != cmd.url) return;
            if (cmd.order != null && (cmd.order.Length > 80 || cmd.order.Any(i => i < 0 || i >= 80))) return;
            call = "window.__baiPage && window.__baiPage(" +
                json.Serialize(new {op=cmd.cmd, order=cmd.order, pick=cmd.pick, revision=cmd.revision}) + ");";
        }
        try {
            // No search terms, browsing history, or saved weights enter a page.
            await tab.Core.ExecuteScriptAsync("if(location.href===" + json.Serialize(cmd.url) + "){" + call + "\n}");
        } catch (Exception) {
            if (Live(tab,view) && tab == Current) Send(new {type="error",message="This page could not be adapted."});
        }
    }

    // Only the packaged top-level shell can send these narrowly defined commands.
    public class Command {
        public string cmd {get;set;}
        public string url {get;set;}
        public int id {get;set;}
        public int top {get;set;}
        public int side {get;set;}
        public int pick {get;set;}
        public int revision {get;set;}
        public int[] order {get;set;}
    }
    void OnMessage(object sender, CoreWebView2WebMessageReceivedEventArgs args) {
        if (exiting || args.Source != ShellUrl || shell.CoreWebView2.Source != ShellUrl) return;
        Command m;
        try { m = json.Deserialize<Command>(args.WebMessageAsJson); } catch { return; }
        if (m == null) return;
        if (m.cmd == "ready") {
            ready = true;
            if (tabs.Count == 0) Add(); else Snapshot();
            return;
        }
        var tab = Current;
        if (tab == null) return;
        switch(m.cmd) {
            case "watch": case "adapt": case "detach": case "jump":
                SiteCommand(tabs.Find(t => t.Id == m.id),m); break;
            case "layout":
                top = Math.Min(Math.Max(m.top, 50), 480);
                side = Math.Max(0, Math.Min(m.side, shell.Width-100));
                LayoutViews(); break;
            case "new": Add(); break;
            case "select": SelectTab(tabs.Find(t => t.Id == m.id), true); break;
            case "closeTab": Remove(tabs.Find(t => t.Id == m.id)); break;
            case "reopen": if (closed.Count > 0) Add(closed.Pop()); break;
            case "go": Navigate(tab,m.url); break;
            case "open": if (WebUrl(m.url)) Add(m.url); break;
            case "back": Back(tab); break;
            case "forward": Forward(tab); break;
            case "home": Home(tab); break;
            case "reload":
                if (tab.Home) FocusUI("address");
                else if (tab.Core != null) tab.Core.Reload();
                break;
            case "stop": if (tab.Core != null) tab.Core.Stop(); break;
            case "downloads":
                var target = tab.Core ?? tabs.Select(t => t.Core).FirstOrDefault(c => c != null);
                if (target != null) {
                    var owner = tabs.First(t => t.Core == target);
                    if (owner.Home) Forward(owner); else SelectTab(owner,true);
                    if (target.IsDefaultDownloadDialogOpen) target.CloseDefaultDownloadDialog();
                    else target.OpenDefaultDownloadDialog();
                } else Send(new {type="error",message="Open a website to view downloads."});
                break;
            case "minimize": WindowState=FormWindowState.Minimized; break;
            case "maximize": Maximize(); break;
            case "exit": BeginInvoke(new Action(Close)); break;
            case "drag":
                if (MouseButtons == MouseButtons.Left && WindowState == FormWindowState.Normal) {
                    ReleaseCapture();
                    SendMessage(Handle,0xA1,(IntPtr)2,IntPtr.Zero);
                }
                break;
        }
    }
}
