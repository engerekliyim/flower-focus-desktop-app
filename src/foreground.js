// Öndeki pencerenin başlığını ve uygulamasının adını okur. Native modül ya da derleme gerekmez.
// Her soruda yalnızca o anki başlık ve uygulama adı döner; hiçbir şey kaydedilmez, ekran görüntüsü alınmaz.
//
// Windows: arka planda tek bir gizli PowerShell süreci açık kalır ve Win32 API'sini
// (GetForegroundWindow, GetWindowText, QueryFullProcessImageName) çağırır. Uygulama adı dosya adıdır (ör. Code.exe).
//
// macOS: her soruda sistemin osascript aracı (JavaScript for Automation) çalışır.
// Uygulama adı NSWorkspace'ten (ör. "Code", "Adobe Photoshop 2025"), pencere başlığı
// CGWindowListCopyWindowInfo'dan okunur. Diğer uygulamaların pencere başlıkları için macOS
// "Ekran Kaydı" izni ister; izin yoksa başlık boş gelir ve bitki yalnızca uygulama adıyla çalışır.
// (İzin adı öyle olsa da ekran görüntüsü alınmaz; yalnızca başlık metni okunur.)
const { spawn, execFile } = require('child_process');

// macOS: öndeki uygulama ve onun en üstteki normal penceresinin başlığı. titles: diğer
// uygulamaların başlıkları okunabiliyor mu (Ekran Kaydı izni var mı).
const MAC_SCRIPT = `
ObjC.import('AppKit');
ObjC.import('CoreGraphics');
(function () {
  var app = $.NSWorkspace.sharedWorkspace.frontmostApplication;
  if (!app || app.isNil()) return JSON.stringify({ title: '', exe: '', pid: 0, titles: false });
  var pid = app.processIdentifier;
  var name = ObjC.unwrap(app.localizedName) || '';
  var self = $.NSProcessInfo.processInfo.processIdentifier;
  var list = ObjC.castRefToObject($.CGWindowListCopyWindowInfo(1 | 16, 0)); // ekrandakiler, masaüstü hariç
  var title = '';
  var found = false;
  var titles = false;
  for (var i = 0; i < list.count; i++) {
    var w = list.objectAtIndex(i);
    if (ObjC.unwrap(w.objectForKey('kCGWindowLayer')) !== 0) continue; // yalnızca normal pencereler
    var owner = ObjC.unwrap(w.objectForKey('kCGWindowOwnerPID'));
    var nm = w.objectForKey('kCGWindowName');
    var hasName = !!nm && !nm.isNil() && ObjC.unwrap(nm) !== '';
    if (hasName && owner !== self) titles = true;
    if (!found && owner === pid) {
      found = true;
      if (hasName) title = ObjC.unwrap(nm);
    }
  }
  return JSON.stringify({ title: title, exe: name, pid: pid, titles: titles });
})();
`;

function queryMac(timeoutMs) {
  return new Promise((resolve) => {
    execFile('osascript', ['-l', 'JavaScript', '-e', MAC_SCRIPT], { timeout: timeoutMs }, (err, stdout) => {
      if (err) return resolve(null);
      try {
        const m = JSON.parse(String(stdout).trim());
        resolve({ title: String(m.title || ''), exe: String(m.exe || ''), pid: Number(m.pid) || 0, titles: !!m.titles });
      } catch {
        resolve(null);
      }
    });
  });
}

const SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class BitkiOnPencere {
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern int GetWindowTextLength(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr h, uint flags, StringBuilder s, ref uint n);
  public static string Baslik() {
    IntPtr h = GetForegroundWindow();
    if (h == IntPtr.Zero) return "";
    int n = GetWindowTextLength(h);
    StringBuilder s = new StringBuilder(n + 1);
    GetWindowText(h, s, s.Capacity);
    return s.ToString();
  }
  public static uint Pid() {
    IntPtr h = GetForegroundWindow();
    if (h == IntPtr.Zero) return 0;
    uint pid;
    GetWindowThreadProcessId(h, out pid);
    return pid;
  }
  public static string Uygulama() {
    IntPtr h = GetForegroundWindow();
    if (h == IntPtr.Zero) return "";
    uint pid;
    GetWindowThreadProcessId(h, out pid);
    IntPtr p = OpenProcess(0x1000, false, pid);
    if (p == IntPtr.Zero) return "";
    try {
      StringBuilder s = new StringBuilder(1024);
      uint n = (uint)s.Capacity;
      if (!QueryFullProcessImageName(p, 0, s, ref n)) return "";
      return System.IO.Path.GetFileName(s.ToString());
    } finally { CloseHandle(p); }
  }
}
"@
[Console]::Out.WriteLine('{"hazir":true}')
[Console]::Out.Flush()
while ($true) {
  $satir = [Console]::In.ReadLine()
  if ($satir -eq $null) { break }
  $cevap = @{ title = [BitkiOnPencere]::Baslik(); exe = [BitkiOnPencere]::Uygulama(); pid = [BitkiOnPencere]::Pid() } | ConvertTo-Json -Compress
  [Console]::Out.WriteLine($cevap)
  [Console]::Out.Flush()
}
`;

class ForegroundReader {
  constructor() {
    this.proc = null;
    this.buf = '';
    this.waiting = []; // sırayla cevap bekleyen sorular
    this.ready = null;
    this.restartAt = 0;
  }

  get supported() {
    return process.platform === 'win32' || process.platform === 'darwin';
  }

  start() {
    if (process.platform !== 'win32' || this.proc) return;
    const encoded = Buffer.from(SCRIPT, 'utf16le').toString('base64');
    const proc = spawn(
      'powershell.exe',
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
      { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] }
    );
    this.proc = proc;
    this.buf = '';
    let markReady;
    this.ready = new Promise((r) => (markReady = r));
    proc.stdout.setEncoding('utf8');
    proc.stdout.on('data', (chunk) => {
      this.buf += chunk;
      let i;
      while ((i = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, i).trim();
        this.buf = this.buf.slice(i + 1);
        if (!line) continue;
        let msg;
        try {
          msg = JSON.parse(line);
        } catch {
          continue;
        }
        if (msg.hazir) {
          markReady(true);
          continue;
        }
        const w = this.waiting.shift();
        if (w) w({ title: String(msg.title || ''), exe: String(msg.exe || ''), pid: Number(msg.pid) || 0 });
      }
    });
    const onGone = () => {
      if (this.proc !== proc) return;
      this.proc = null;
      markReady(false);
      for (const w of this.waiting.splice(0)) w(null);
      this.restartAt = Date.now() + 5000; // çöktüyse biraz bekleyip yeniden dene
    };
    proc.on('exit', onGone);
    proc.on('error', onGone);
    proc.stdin.on('error', () => {});
  }

  // { title, exe, pid } (macOS'ta ek olarak titles) ya da okunamazsa null
  async query(timeoutMs = 4000) {
    if (!this.supported) return null;
    if (process.platform === 'darwin') return queryMac(timeoutMs);
    if (!this.proc) {
      if (Date.now() < this.restartAt) return null;
      this.start();
    }
    const proc = this.proc;
    if (!(await this.ready) || this.proc !== proc) return null;
    return new Promise((resolve) => {
      let done = false;
      const finish = (v) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(v);
      };
      const timer = setTimeout(() => {
        // Cevap gelmedi: sırayı bozmamak için süreci yeniden başlat.
        const i = this.waiting.indexOf(finish);
        if (i >= 0) this.waiting.splice(i, 1);
        this.stop();
        finish(null);
      }, timeoutMs);
      this.waiting.push(finish);
      proc.stdin.write('?\n');
    });
  }

  stop() {
    const proc = this.proc;
    this.proc = null;
    for (const w of this.waiting.splice(0)) w(null);
    if (proc) {
      try {
        proc.stdin.end();
        proc.kill();
      } catch {}
    }
  }
}

module.exports = { ForegroundReader };
