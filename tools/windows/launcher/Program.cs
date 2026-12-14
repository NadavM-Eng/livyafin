// Entry point of WholphinWeb.exe, the Windows tray app of the native server: reads its arguments, finds node.exe and
// the port, keeps one tray per port, and also works as a client that sends one command to a running tray.
//
//   WholphinWeb.exe [--home <dir>] [--config <file>] [--port <n>] [--node <node.exe>] [--auto] [--test-open <file>]
//   WholphinWeb.exe [--port <n>] --command ping|state|tooltip|menu|status|open|admin|logs|show-status|double-click|restart|stop|start|quit
//
// --home defaults to the folder above the exe (dev\native when the exe sits in dev\native\bin), --config to
// <home>\server.env, --node to NATIVE_NODE of the configuration or else node.exe on PATH. The download's build
// (package.ps1 -Portable, Build.Portable) uses its own layout instead: home <exe folder>\app, the scripts and node.exe
// in app\bin, the configuration server.env beside the exe, written from server.example.env on the first start, and the
// extra commands settings and autostart. --auto: started by the
// sign-in task or its watchdog repeat: a tray already running the port, or a Quit during this sign-in (run\<port>\quit),
// means exit at once, silently; a server held by stop.ps1 stays stopped. Started by hand, it clears both. --test-open: write what "Open ..." and "Show status" would
// show to a file instead of opening a browser, Explorer or a window (for headless tests).
// Built by tools\windows\package.ps1 with the C# compiler of the .NET Framework that ships with Windows.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Pipes;
using System.Runtime.InteropServices;
using System.Security.AccessControl;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace WholphinWeb
{
    sealed class Options
    {
        public string Home;
        public string Config;
        public int Port;
        public string Node;
        public bool Auto;
        public string TestOpen;
        public string Command;

        public static Options Parse(string[] argv)
        {
            var o = new Options();
            for (int i = 0; i < argv.Length; i++)
            {
                string a = argv[i];
                Func<string> next = () =>
                {
                    if (i + 1 >= argv.Length) throw new ArgumentException(a + " needs a value");
                    return argv[++i];
                };
                switch (a)
                {
                    case "--home": o.Home = next(); break;
                    case "--config": o.Config = next(); break;
                    case "--node": o.Node = next(); break;
                    case "--test-open": o.TestOpen = next(); break;
                    case "--command": o.Command = next(); break;
                    case "--auto": o.Auto = true; break;
                    case "--port":
                        int p;
                        if (!int.TryParse(next(), out p) || p < 1 || p > 65535) throw new ArgumentException("--port needs a port number");
                        o.Port = p;
                        break;
                    default: throw new ArgumentException("unknown argument " + a);
                }
            }
            return o;
        }
    }

    /// <summary>Paths and endpoint of one port, resolved once at start.</summary>
    sealed class Settings
    {
        public string Home, Config, Node, Host, BinDir, SupervisorJs, NativeCli, RunDir, LogDir, HoldPath, StopPath, StatePath, TestOpen;
        public int Port;
        public bool Auto;

        public string BaseUrl { get { return "http://" + Host + ":" + Port + "/"; } }
        public string LockPipe { get { return "wholphin-web-native-" + Port; } }
        /// <summary>The tray's command pipe; the download's own name, so it never answers for (or talks to) the owner's tray of the same port.</summary>
        public static string TrayPipe(int port) { return (Build.Portable ? Build.AppName.ToLowerInvariant() : "wholphin-web") + "-tray-" + port; }

        public static Settings Resolve(Options o, bool needEndpoint)
        {
            var s = new Settings();
            string exeDir = ExeDir;
            s.BinDir = Build.Portable ? Path.Combine(exeDir, "app", "bin") : exeDir;
            s.Home = Path.GetFullPath(o.Home ?? DefaultHome(exeDir)).TrimEnd('\\', '/');
            s.Config = ConfigPath(o, s.Home);
            s.SupervisorJs = Path.Combine(s.BinDir, "supervise.mjs");
            s.NativeCli = Path.Combine(s.BinDir, "native-cli.mjs");
            s.Auto = o.Auto;
            s.TestOpen = o.TestOpen == null ? null : Path.GetFullPath(o.TestOpen);
            s.Port = o.Port;
            s.Host = "127.0.0.1";
            s.Node = o.Node ?? (Build.Portable ? Path.Combine(s.BinDir, "node.exe") : FindOnPath("node.exe"));
            if (needEndpoint)
            {
                string unpack = " is missing from " + s.BinDir + " (unpack the whole download again)";
                if (s.Node == null || !File.Exists(s.Node)) throw new InvalidOperationException(Build.Portable ? "node.exe" + unpack : "node.exe was not found (install Node.js, or pass --node)");
                if (!File.Exists(s.Config)) throw new InvalidOperationException("configuration file not found: " + s.Config);
                if (!File.Exists(s.SupervisorJs) || !File.Exists(s.NativeCli)) throw new InvalidOperationException(Build.Portable ? "supervise.mjs or native-cli.mjs" + unpack : "supervise.mjs or native-cli.mjs is missing next to the exe (run tools\\windows\\package.ps1)");
                var args = Quote(s.NativeCli) + " endpoint " + Quote(s.Config) + (o.Port > 0 ? " " + o.Port : "");
                string err;
                string json = RunCapture(s.Node, args, s.Home, out err);
                if (json == null) throw new InvalidOperationException("configuration file: " + err);
                var d = (Dictionary<string, object>)new JavaScriptSerializer().DeserializeObject(json);
                s.Port = Convert.ToInt32(d["port"]);
                s.Host = (string)d["host"];
                var pinned = d.ContainsKey("node") ? d["node"] as string : null;
                if (o.Node == null && !string.IsNullOrEmpty(pinned))
                {
                    if (!File.Exists(pinned)) throw new InvalidOperationException("NATIVE_NODE does not name an existing file");
                    s.Node = pinned;
                }
            }
            s.RunDir = Path.Combine(s.Home, "run", s.Port.ToString());
            s.LogDir = Path.Combine(s.Home, "logs", s.Port.ToString());
            s.HoldPath = Path.Combine(s.RunDir, "hold");
            s.StopPath = Path.Combine(s.RunDir, "stop.request");
            s.StatePath = Path.Combine(s.RunDir, "state.json");
            return s;
        }

        /// <summary>run\&lt;port&gt; of a home (the default home when none is given), without asking node anything.</summary>
        public static string RunDirOf(string home, int port)
        {
            string h = Path.GetFullPath(home ?? DefaultHome(ExeDir)).TrimEnd('\\', '/');
            return Path.Combine(h, "run", port.ToString());
        }

        public static string ExeDir { get { return Path.GetDirectoryName(Path.GetFullPath(Application.ExecutablePath)); } }

        /// <summary>The supervisor's home when --home is not given: the exe's parent folder, or app\ beside the download's exe.</summary>
        public static string DefaultHome(string exeDir) { return Build.Portable ? Path.Combine(exeDir, "app") : Path.Combine(exeDir, ".."); }

        static string ConfigPath(Options o, string home) { return Path.GetFullPath(o.Config ?? Path.Combine(Build.Portable ? ExeDir : home, "server.env")); }

        /// <summary>
        /// The download's first start: server.env from server.example.env beside the exe, with a new random SIGNUP_SECRET
        /// (only sign-up and Seerr access without a sign-in use it; a secret is never shipped). False when it exists.
        /// </summary>
        public static bool CreateConfig(Options o)
        {
            string config = ConfigPath(o, null);
            if (File.Exists(config)) return false;
            string text = File.ReadAllText(Path.Combine(ExeDir, "server.example.env"), Encoding.UTF8);
            var secret = new byte[32];
            using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(secret);
            text = Regex.Replace(text, @"(?m)^SIGNUP_SECRET=[ \t]*(?=\r?$)", "SIGNUP_SECRET=" + Convert.ToBase64String(secret));
            string tmp = config + "." + Process.GetCurrentProcess().Id + ".tmp";
            File.WriteAllText(tmp, text, new UTF8Encoding(false));
            try { File.Move(tmp, config); }
            catch (IOException)
            {
                // a second first start won the race
                if (!File.Exists(config)) throw;
                File.Delete(tmp);
                return false;
            }
            return true;
        }

        /// <summary>Why the download will not start the server with the configuration as it is now (native-lib.mjs releaseConfigProblem), or "".</summary>
        public string ConfigProblem()
        {
            try
            {
                string err;
                string text = RunCapture(Node, Quote(NativeCli) + " check " + Quote(Config) + " " + Quote(Home), Home, out err);
                return text == null ? "settings file: " + err : text.Trim();
            }
            catch (Exception e) { return "could not check the settings with node.exe: " + e.Message; }
        }

        /// <summary>
        /// The download's folder check (it warns, it does not refuse): another account that may write to the folder,
        /// app\bin or node.exe could replace a program or put a DLL beside node.exe, and one that may read server.env
        /// reads its secret. "" when only this account, SYSTEM and the administrators may.
        /// </summary>
        public string FolderWarning()
        {
            // WriteData, AppendData, DeleteChild, Delete, WRITE_DAC, WRITE_OWNER, GENERIC_ALL, GENERIC_WRITE
            const int write = 0x2 | 0x4 | 0x40 | 0x10000 | 0x40000 | 0x80000 | 0x10000000 | 0x40000000;
            // ReadData, GENERIC_ALL, GENERIC_READ
            const int read = 0x1 | 0x10000000 | unchecked((int)0x80000000);
            bool others = OthersMay(ExeDir, write) || OthersMay(BinDir, write) || OthersMay(Node, write) || OthersMay(Config, read);
            return others ? "Other accounts of this PC can change " + Build.AppName + "'s folder or read its settings, so they could replace its programs or read its secret. Move the folder into your own user folder, such as C:\\Users\\<you>\\AppData\\Local\\" + Build.AppName + "." : "";
        }

        static bool OthersMay(string path, int rights)
        {
            try
            {
                FileSystemSecurity acl = Directory.Exists(path) ? (FileSystemSecurity)Directory.GetAccessControl(path) : File.GetAccessControl(path);
                var me = WindowsIdentity.GetCurrent().User;
                foreach (FileSystemAccessRule r in acl.GetAccessRules(true, true, typeof(SecurityIdentifier)))
                {
                    var sid = (SecurityIdentifier)r.IdentityReference;
                    if (r.AccessControlType != AccessControlType.Allow || (r.PropagationFlags & PropagationFlags.InheritOnly) != 0) continue;
                    if (sid == me || sid.IsWellKnown(WellKnownSidType.LocalSystemSid) || sid.IsWellKnown(WellKnownSidType.BuiltinAdministratorsSid)
                        || sid.IsWellKnown(WellKnownSidType.CreatorOwnerSid) || sid.Value == TrustedInstaller) continue;
                    if (((int)r.FileSystemRights & rights) != 0) return true;
                }
            }
            catch (Exception) { }
            return false;
        }

        const string TrustedInstaller = "S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464";

        static string FindOnPath(string exe)
        {
            var path = Environment.GetEnvironmentVariable("PATH") ?? "";
            foreach (var dir in path.Split(';'))
            {
                var d = dir.Trim().Trim('"');
                if (d.Length == 0) continue;
                try
                {
                    var p = Path.Combine(d, exe);
                    if (File.Exists(p)) return p;
                }
                catch (ArgumentException) { }
            }
            return null;
        }

        /// <summary>Runs a console program hidden and returns its standard output, or null (error text in err) on failure.</summary>
        static string RunCapture(string exe, string args, string cwd, out string err)
        {
            var psi = new ProcessStartInfo(exe, args)
            {
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                WorkingDirectory = cwd,
                StandardOutputEncoding = Encoding.UTF8,
            };
            using (var p = Process.Start(psi))
            {
                var errTask = p.StandardError.ReadToEndAsync();
                string output = p.StandardOutput.ReadToEnd();
                if (!p.WaitForExit(20000)) { try { p.Kill(); } catch { } err = "node did not answer"; return null; }
                err = errTask.Result.Trim();
                return p.ExitCode == 0 ? output : null;
            }
        }

        /// <summary>One command-line argument, quoted by the rules CommandLineToArgvW and Node read back.</summary>
        public static string Quote(string arg)
        {
            if (arg.Length > 0 && arg.IndexOfAny(new[] { ' ', '\t', '"' }) < 0) return arg;
            var sb = new StringBuilder("\"");
            int slashes = 0;
            foreach (char c in arg)
            {
                if (c == '\\') { slashes++; continue; }
                if (c == '"') { sb.Append('\\', slashes * 2 + 1); sb.Append('"'); slashes = 0; continue; }
                sb.Append('\\', slashes); slashes = 0; sb.Append(c);
            }
            sb.Append('\\', slashes * 2);
            sb.Append('"');
            return sb.ToString();
        }
    }

    /// <summary>Sends one line to the tray of a port and returns its answer (null when no tray answers).</summary>
    static class Client
    {
        public static string Send(int port, string command, int timeoutMs)
        {
            try
            {
                using (var c = new NamedPipeClientStream(".", Settings.TrayPipe(port), PipeDirection.InOut))
                {
                    c.Connect(timeoutMs);
                    var bytes = new UTF8Encoding(false).GetBytes(command + "\n");
                    c.Write(bytes, 0, bytes.Length);
                    c.Flush();
                    using (var r = new StreamReader(c, new UTF8Encoding(false))) return r.ReadToEnd();
                }
            }
            catch (TimeoutException) { return null; }
            catch (IOException) { return null; }
        }
    }

    static class Program
    {
        [STAThread]
        static int Main(string[] argv)
        {
            Options o;
            try { o = Options.Parse(argv); }
            catch (ArgumentException e) { return Fail(null, e.Message, false); }

            if (o.Command != null)
            {
                Settings cs;
                try { cs = Settings.Resolve(o, o.Port == 0); }
                catch (Exception e) { return Fail(null, e.Message, false); }
                var reply = Client.Send(cs.Port, o.Command, 3000);
                if (reply == null) { Console.Error.WriteLine("No " + Build.AppName + " tray answers on port " + cs.Port + "."); return 1; }
                Console.Out.Write(reply);
                return 0;
            }

            // A watchdog run of the sign-in task (--auto, every few minutes) while a tray already runs this port: leave at
            // once, before starting node to read the configuration, and send the running tray nothing.
            Mutex running;
            if (o.Auto && o.Port > 0 && Mutex.TryOpenExisting(TrayMutex(o.Port), out running)) { running.Dispose(); return 0; }
            // Closed with Quit during this sign-in: an --auto run (the watchdog repeat) leaves it closed.
            if (o.Auto && o.Port > 0 && QuitHolds(Settings.RunDirOf(o.Home, o.Port))) return 0;

            // The download has no watchdog repeat, so its sign-in start may show a problem too.
            bool interactive = (!o.Auto || Build.Portable) && o.TestOpen == null;
            bool firstRun = false;
            if (Build.Portable)
            {
                try { firstRun = Settings.CreateConfig(o); }
                catch (Exception e) { return Fail(o, "could not write the settings file: " + e.Message, interactive); }
            }
            Settings s;
            try { s = Settings.Resolve(o, true); }
            catch (Exception e) { return Fail(o, e.Message, interactive); }
            if (o.Auto && QuitHolds(s.RunDir)) return 0;

            bool created;
            using (var mutex = new Mutex(true, TrayMutex(s.Port), out created))
            {
                if (!created)
                {
                    // Started again by hand while the tray runs: start the server if it was stopped, and open the app.
                    // An --auto (watchdog) run sends nothing: it must never start a held server or open a browser.
                    if (!o.Auto)
                    {
                        Client.Send(s.Port, "start", 3000);
                        if (o.TestOpen == null) Client.Send(s.Port, "open", 3000);
                    }
                    return 0;
                }
                var log = new Log(s.LogDir);
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
                Application.ThreadException += (sender, e) => log.Write("unexpected error: " + e.Exception);
                AppDomain.CurrentDomain.UnhandledException += (sender, e) => log.Write("fatal error: " + e.ExceptionObject);
                SynchronizationContext.SetSynchronizationContext(new WindowsFormsSynchronizationContext());
                var app = new TrayApp(s, log, firstRun);
                Application.Run(app);
                mutex.ReleaseMutex();
                return 0;
            }
        }

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        struct WTSINFOW
        {
            public int State, SessionId, IncomingBytes, OutgoingBytes, IncomingFrames, OutgoingFrames, IncomingCompressedBytes, OutgoingCompressedBytes;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string WinStationName;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 17)] public string Domain;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 21)] public string UserName;
            public long ConnectTime, DisconnectTime, LastInputTime, LogonTime, CurrentTime;
        }

        [DllImport("wtsapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        static extern bool WTSQuerySessionInformation(IntPtr server, int sessionId, int infoClass, out IntPtr buffer, out int bytes);

        [DllImport("wtsapi32.dll")]
        static extern void WTSFreeMemory(IntPtr memory);

        /// <summary>When this Windows sign-in session began (UTC), or null when Windows does not say.</summary>
        public static DateTime? SessionLogonUtc()
        {
            IntPtr buf;
            int n;
            // WTS_CURRENT_SERVER_HANDLE, WTS_CURRENT_SESSION, WTSSessionInfo
            if (!WTSQuerySessionInformation(IntPtr.Zero, -1, 24, out buf, out n)) return null;
            try
            {
                var info = (WTSINFOW)Marshal.PtrToStructure(buf, typeof(WTSINFOW));
                return info.LogonTime > 0 ? DateTime.FromFileTimeUtc(info.LogonTime) : (DateTime?)null;
            }
            finally { WTSFreeMemory(buf); }
        }

        /// <summary>
        /// Whether a "quit" marker (written by the tray's Quit) keeps an --auto run from starting the tray. One task's
        /// actions run for every trigger, so the run cannot tell the sign-in trigger from the watchdog repeat; the time
        /// can: a marker older than this sign-in session is from before it, so this is the first run after a new sign-in
        /// (or a restart of the PC) and the marker is cleared. A marker written during this session holds.
        /// </summary>
        static bool QuitHolds(string runDir)
        {
            string path = Path.Combine(runDir, "quit");
            if (!File.Exists(path)) return false;
            var logon = SessionLogonUtc();
            if (logon.HasValue && File.GetLastWriteTimeUtc(path) < logon.Value)
            {
                try { File.Delete(path); } catch { }
                new Log(Path.Combine(Path.GetDirectoryName(Path.GetDirectoryName(runDir)), "logs", Path.GetFileName(runDir)))
                    .Write("quit marker is from before this sign-in (" + logon.Value.ToLocalTime().ToString("yyyy-MM-dd HH:mm:ss") + "): cleared, starting");
                return false;
            }
            return true;
        }

        /// <summary>One tray per port in this sign-in session.</summary>
        static string TrayMutex(int port) { return @"Local\" + (Build.Portable ? Build.AppName : "WholphinWeb") + ".Tray." + port; }

        /// <summary>Startup errors go to logs\tray-errors.log; a message box only when a person started the exe by hand.</summary>
        static int Fail(Options o, string message, bool interactive)
        {
            try
            {
                string home = o != null && o.Home != null ? o.Home : Settings.DefaultHome(Settings.ExeDir);
                string dir = Path.Combine(Path.GetFullPath(home), "logs");
                Directory.CreateDirectory(dir);
                File.AppendAllText(Path.Combine(dir, "tray-errors.log"), DateTime.Now.ToString("o") + " " + message + Environment.NewLine);
            }
            catch { }
            try { Console.Error.WriteLine(message); } catch { }
            if (interactive) MessageBox.Show(message, Build.AppName, MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 2;
        }
    }
}
