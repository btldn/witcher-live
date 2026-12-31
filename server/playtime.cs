// Only the process lifetime and an activity timestamp leave this helper.
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;

public static class Playtime {
    [StructLayout(LayoutKind.Sequential)]
    struct LastInput { public uint Size, Tick; }
    [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LastInput input);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out int pid);
    [StructLayout(LayoutKind.Sequential)]
    struct Pad {
        public uint Packet;
        public ushort Buttons;
        public byte LT, RT;
        public short LX, LY, RX, RY;
    }
    [DllImport("xinput1_4.dll")] static extern uint XInputGetState(int index, out Pad state);
    static bool[] connected = new bool[4];
    static bool xinput = true;
    static int sample;
    static bool ControllerActive() {
        if (!xinput) return false;
        // Look for disconnected pads less often. Ignore stick drift and trigger noise.
        bool scan = sample++ % 20 == 0;
        try {
            for (int i = 0; i < connected.Length; i++) {
                if (!scan && !connected[i]) continue;
                Pad p;
                connected[i] = XInputGetState(i, out p) == 0;
                if (connected[i] && (p.Buttons != 0 || p.LT > 30 || p.RT > 30 ||
                    Math.Abs((int)p.LX) > 7849 || Math.Abs((int)p.LY) > 7849 ||
                    Math.Abs((int)p.RX) > 8689 || Math.Abs((int)p.RY) > 8689)) return true;
            }
        } catch (DllNotFoundException) { xinput = false; }
        return false;
    }

    static long Stamp(DateTime dt) { return new DateTimeOffset(dt).ToUnixTimeMilliseconds(); }
    static volatile bool done;
    public static void Run(bool afk) {
        // EOF also ends the helper if the Node server is killed.
        new Thread(() => { Console.ReadLine(); done = true; }) { IsBackground = true }.Start();
        Process game = null;
        int session = Process.GetCurrentProcess().SessionId;
        while (!done) {
            if (game == null) {
                foreach (var candidate in Process.GetProcessesByName("witcher3")) {
                    try {
                        if (game == null && candidate.SessionId == session) {
                            game = candidate;
                        }
                    } catch (InvalidOperationException) {}
                    if (game != candidate) candidate.Dispose();
                }
            }

            long now = Stamp(DateTime.UtcNow), activity = 0;
            if (afk && game != null) {
                int foreground;
                GetWindowThreadProcessId(GetForegroundWindow(), out foreground);
                if (foreground == game.Id) {
                    LastInput input = new LastInput { Size = 8 };
                    if (GetLastInputInfo(ref input)) {
                        uint age = unchecked((uint)Environment.TickCount - input.Tick);
                        if (age < 1500) activity = now - age;
                    }
                    if (ControllerActive()) activity = now;
                }
            }
            Console.WriteLine("{0} {1} {2}", now, game == null ? "waiting" : "playing", activity);
            if (game == null) Thread.Sleep(2000);
            else if (game.WaitForExit(afk ? 250 : 2000)) {
                Console.WriteLine("{0} exit 0", Stamp(DateTime.UtcNow));
                game.Dispose();
                game = null;
            }
        }
    }
}
