'use strict';
const path = require('node:path');
const crypto = require('node:crypto');
const fs = require('node:fs');
const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, nativeImage, nativeTheme, screen, shell, net, session } = require('electron');
const { parseShift, describeShift } = require('./shift.js');

const APP_URL = (process.env.CLOCKMEOUT_URL || 'https://clock-me-out.vercel.app').replace(/\/$/, '') + '/';
const APP_ORIGIN = new URL(APP_URL).origin;
const GOOGLE_HOSTS = new Set(['accounts.google.com', 'accounts.youtube.com']);
const ICON = path.join(__dirname, 'build', 'icon.png');
const CARD = { width: 264, height: 92, margin: 12, snap: 16 };
const TASKBAR_WIDGET = { width: 132, defaultX: 156 }; // defaultX clears the Windows weather widget on the left of the taskbar
const POLL_MS = 3000;
const CLOUD_MS = 60000; // how often the cloud copy is read while the app window is hidden
const CLOUD_SETTLE_MS = 5000; // wait after hiding so the window's last save reaches the cloud first
const PRE_ALERT_MIN = 10;
const PROTOCOL = 'clockmeout';
const LOGIN_TTL_MS = 10 * 60 * 1000;
const JWT_PATTERN = /^[\w-]+\.[\w-]+\.[\w-]+$/;
const IS_MAC = process.platform === 'darwin';
const STARTED_HIDDEN = process.argv.includes('--hidden');

// Light/dark accent + dark background per colour theme (values from app.css)
const THEMES = {
  ocean: ['#4FA8E8', '#5FB8FF', '#0F1B27'],
  forest: ['#2C9664', '#54D498', '#0D2118'],
  sunset: ['#F06F19', '#FA8C42', '#22150C'],
  grape: ['#9054D4', '#B377F8', '#160D21'],
  rose: ['#DD4075', '#FB6A9A', '#210D14'],
  slate: ['#546C8C', '#86A3CB', '#13161B'],
};

const READ_SCRIPT = `(() => { try { const g = (k) => localStorage.getItem(k);
  return { shift: g('cmoShiftState'), theme: g('cmoTheme'), color: g('cmoThemeColor'), token: g('clk_token'), api: g('clk_api') };
} catch { return null; } })()`;

// ---------- settings ----------
const DEFAULTS = { widgetVisible: true, alwaysOnTop: true, notify: true, widgetPos: null, dockTaskbar: process.platform === 'win32', taskbarX: null };
let settings = { ...DEFAULTS };
const settingsPath = () => path.join(app.getPath('userData'), 'settings.json');

function loadSettings() {
  try {
    settings = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(settingsPath(), 'utf8')) };
  } catch {
    settings = { ...DEFAULTS };
  }
}

function saveSettings() {
  try {
    fs.writeFileSync(settingsPath(), JSON.stringify(settings));
  } catch (err) {
    console.error('Could not save settings:', err);
  }
}

// ---------- state ----------
let mainWin = null;
let widgetWin = null;
let tray = null;
let lastView = null;
let widgetLayout = 'card';
let lastTip = '';
let lastProgress = -2;
let refreshing = false;
let pendingLogin = null; // { state, expires } for the Google sign-in running in the system browser
let offlineRetry = null;
const fired = new Set();
const current = { raw: null, signedIn: false };
const cache = { theme: null, color: null, creds: null, cloud: null, lastCloudAt: 0 };

const windowActive = () => Boolean(mainWin && !mainWin.isDestroyed() && mainWin.isVisible() && !mainWin.isMinimized());
const onAppPage = () => Boolean(mainWin && !mainWin.isDestroyed() && mainWin.webContents.getURL().startsWith(APP_ORIGIN));

// ---------- reading the shift ----------
async function readWindow() {
  try {
    return await mainWin.webContents.executeJavaScript(READ_SCRIPT, true);
  } catch {
    return null;
  }
}

// undefined = could not read; { shift } = cloud copy (shift is null when the cloud has none)
async function readCloud({ token, api }) {
  try {
    const res = await net.fetch(`${api.replace(/\/$/, '')}/state`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
    if (!res.ok) return undefined;
    const json = await res.json();
    return { shift: json?.data?.cmoShiftState ?? null };
  } catch {
    return undefined;
  }
}

async function refresh() {
  if (refreshing) return;
  refreshing = true;
  try {
    const local = onAppPage() ? await readWindow() : null;
    if (local) {
      cache.theme = local.theme;
      cache.color = local.color;
      cache.creds = local.token && local.api ? { token: local.token, api: local.api } : null;
      current.signedIn = Boolean(local.token);
      current.raw = local.shift;
    }
    if (windowActive()) { // the open app is the freshest copy, and it syncs itself
      cache.cloud = null;
      cache.lastCloudAt = Date.now() - CLOUD_MS + CLOUD_SETTLE_MS;
      return;
    }
    if (cache.creds && Date.now() - cache.lastCloudAt >= CLOUD_MS) {
      cache.lastCloudAt = Date.now();
      const cloud = await readCloud(cache.creds);
      if (cloud) cache.cloud = cloud;
    }
    if (cache.cloud) current.raw = cache.cloud.shift;
  } finally {
    refreshing = false;
  }
}

// ---------- view model, tray, taskbar, notifications ----------
function buildView(now) {
  const view = describeShift(parseShift(current.raw, now), now, current.signedIn);
  const dark = cache.theme === 'dark';
  const [light, darkAccent, darkBg] = THEMES[cache.color] || THEMES.ocean;
  return { ...view, dark, systemDark: nativeTheme.shouldUseDarkColors, layout: widgetLayout, accent: dark ? darkAccent : light, bg: dark ? darkBg : '#FFFFFF' };
}

function notify(title, body) {
  if (!settings.notify || !Notification.isSupported()) return;
  const n = new Notification({ title, body, icon: ICON });
  n.on('click', showMain);
  n.show();
}

function runAlerts(view) {
  if (view.phase === 'running' && view.msLeft <= PRE_ALERT_MIN * 60000 && !fired.has(`${view.endsAt}:pre`)) {
    fired.add(`${view.endsAt}:pre`);
    notify(`Clock out in ${Math.ceil(view.msLeft / 60000)} min`, `Your shift ends at ${view.outAt}.`);
  }
  if (view.phase === 'overtime' && view.msOver <= 5 * 60000 && !fired.has(`${view.endsAt}:out`)) {
    fired.add(`${view.endsAt}:out`);
    notify('Time to clock out', `Target reached at ${view.outAt}. Go home.`);
  }
}

function updateProgress(view) {
  if (!windowActive()) return;
  const value = view.phase === 'running' || view.phase === 'overtime' ? view.fraction : -1;
  if (Math.abs(value - lastProgress) < 0.002) return;
  lastProgress = value;
  mainWin.setProgressBar(value); // taskbar button progress (Windows/Linux Unity) or dock progress (macOS)
}

function tick() {
  const layout = dockedToTaskbar() ? 'taskbar' : 'card';
  if (layout !== widgetLayout) relayoutWidget();
  const view = buildView(Date.now());
  lastView = view;
  if (widgetWin && !widgetWin.isDestroyed() && widgetWin.isVisible()) widgetWin.webContents.send('widget:view', view);
  if (view.tip !== lastTip) {
    lastTip = view.tip;
    tray?.setToolTip(view.tip);
    if (IS_MAC) tray?.setTitle(view.trayTitle);
  }
  updateProgress(view);
  runAlerts(view);
}

// ---------- windows ----------
function showMain() {
  if (!mainWin || mainWin.isDestroyed()) return createMain(true);
  if (mainWin.isMinimized()) mainWin.restore();
  mainWin.show();
  mainWin.focus();
}

function isAllowedNav(url) {
  try {
    const u = new URL(url);
    return u.origin === APP_ORIGIN || GOOGLE_HOSTS.has(u.hostname) || u.protocol === 'file:';
  } catch {
    return false;
  }
}

function showOffline() {
  mainWin.loadFile(path.join(__dirname, 'ui', 'offline.html')).catch(() => {});
  clearTimeout(offlineRetry);
  offlineRetry = setTimeout(() => { if (mainWin && !mainWin.isDestroyed()) mainWin.loadURL(APP_URL); }, 10000);
}

function startBrowserLogin() {
  pendingLogin = { state: crypto.randomBytes(16).toString('hex'), expires: Date.now() + LOGIN_TTL_MS };
  shell.openExternal(`${APP_URL}desktop-login?state=${pendingLogin.state}`);
}

// clockmeout://auth?token=<session>&state=<nonce>, sent by the browser page once Google sign-in succeeds
async function handleAuthUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return;
  }
  if (url.protocol !== `${PROTOCOL}:` || url.hostname !== 'auth') return;
  const token = url.searchParams.get('token') || '';
  const valid = pendingLogin && Date.now() < pendingLogin.expires && url.searchParams.get('state') === pendingLogin.state
    && JWT_PATTERN.test(token) && token.length < 4096;
  if (!valid) return;
  pendingLogin = null; // single use
  showMain();
  try {
    if (!onAppPage()) await mainWin.loadURL(APP_URL);
    await mainWin.webContents.executeJavaScript(`localStorage.setItem('clk_token', ${JSON.stringify(token)})`);
    mainWin.loadURL(APP_URL).catch(() => {}); // the sign-in page sees the token and opens the app (its redirect aborts this load)
  } catch (err) {
    console.error('Browser sign-in handoff failed:', err);
  }
}

const findAuthUrl = (argv) => argv.find((arg) => arg.startsWith(`${PROTOCOL}://`));

function createMain(show) {
  mainWin = new BrowserWindow({
    width: 1180, height: 820, minWidth: 380, minHeight: 560, show: false, icon: ICON, title: 'Clock me Out',
    autoHideMenuBar: true, backgroundColor: '#EAF4FC',
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  const wc = mainWin.webContents;
  wc.setWindowOpenHandler(({ url }) => {
    let host = '';
    try { host = new URL(url).hostname; } catch { /* invalid url */ }
    if (GOOGLE_HOSTS.has(host)) { // Google sign-in runs in the system browser, not in an embedded popup
      startBrowserLogin();
      return { action: 'deny' };
    }
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (event, url) => {
    if (isAllowedNav(url)) return;
    event.preventDefault();
    if (/^https?:/.test(url)) shell.openExternal(url);
  });
  wc.on('did-fail-load', (_e, code, _desc, _url, isMainFrame) => { if (isMainFrame && code !== -3) showOffline(); });
  mainWin.once('ready-to-show', () => { if (show) mainWin.show(); });
  mainWin.on('close', (event) => {
    if (app.isQuitting) return;
    event.preventDefault();
    mainWin.hide(); // keep running in the tray with the widget
  });
  mainWin.on('hide', () => { lastProgress = -2; });
  mainWin.loadURL(APP_URL);
}

// Bottom taskbar present (primary display): the widget docks into it, next to the Windows weather widget
function dockedToTaskbar() {
  if (!settings.dockTaskbar) return false;
  const { bounds, workArea } = screen.getPrimaryDisplay();
  return bounds.height - workArea.height >= 24 && workArea.y === bounds.y && workArea.x === bounds.x && workArea.width === bounds.width;
}

function widgetSize() {
  if (!dockedToTaskbar()) return { width: CARD.width, height: CARD.height };
  const { bounds, workArea } = screen.getPrimaryDisplay();
  return { width: TASKBAR_WIDGET.width, height: bounds.height - workArea.height };
}

function defaultWidgetPos() {
  const { bounds, workArea: wa } = screen.getPrimaryDisplay(); // workArea excludes the taskbar
  if (dockedToTaskbar()) return { x: bounds.x + (settings.taskbarX ?? TASKBAR_WIDGET.defaultX), y: wa.y + wa.height };
  return { x: wa.x + wa.width - CARD.width - CARD.margin, y: wa.y + wa.height - CARD.height - CARD.margin };
}

function validWidgetPos(pos) {
  if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return null;
  const wa = screen.getDisplayMatching({ x: pos.x, y: pos.y, width: CARD.width, height: CARD.height }).workArea;
  const inside = pos.x >= wa.x && pos.y >= wa.y && pos.x + CARD.width <= wa.x + wa.width && pos.y + CARD.height <= wa.y + wa.height;
  return inside ? pos : null;
}

function widgetBoundsForLayout() {
  const pos = dockedToTaskbar() ? defaultWidgetPos() : validWidgetPos(settings.widgetPos) || defaultWidgetPos();
  return { ...pos, ...widgetSize() };
}

function relayoutWidget() {
  if (!widgetWin || widgetWin.isDestroyed()) return;
  widgetLayout = dockedToTaskbar() ? 'taskbar' : 'card';
  widgetWin.setBounds(widgetBoundsForLayout());
}

function snapToEdges() {
  if (!widgetWin || widgetWin.isDestroyed()) return;
  const b = widgetWin.getBounds();
  const size = widgetSize();
  if (widgetLayout === 'taskbar') { // horizontal only, locked to the taskbar row
    const { bounds } = screen.getPrimaryDisplay();
    const x = Math.min(Math.max(b.x, bounds.x), bounds.x + bounds.width - size.width);
    const { y } = defaultWidgetPos();
    if (x !== b.x || y !== b.y) widgetWin.setBounds({ x, y, ...size });
    settings.taskbarX = x - bounds.x;
    saveSettings();
    return;
  }
  const wa = screen.getDisplayMatching(b).workArea;
  let { x, y } = b;
  const near = (a, c) => Math.abs(a - c) <= CARD.snap;
  if (near(x, wa.x)) x = wa.x + CARD.margin / 2;
  if (near(x + b.width, wa.x + wa.width)) x = wa.x + wa.width - b.width - CARD.margin / 2;
  if (near(y, wa.y)) y = wa.y + CARD.margin / 2;
  if (near(y + b.height, wa.y + wa.height)) y = wa.y + wa.height - b.height - CARD.margin / 2;
  if (x !== b.x || y !== b.y) widgetWin.setBounds({ x, y, ...size });
  settings.widgetPos = { x, y };
  saveSettings();
}

function applyOnTop() {
  if (!widgetWin || widgetWin.isDestroyed()) return;
  widgetWin.setAlwaysOnTop(settings.alwaysOnTop, 'screen-saver'); // above the taskbar
  if (IS_MAC) widgetWin.setVisibleOnAllWorkspaces(settings.alwaysOnTop);
}

// The Windows taskbar re-raises itself above other always-on-top windows whenever another app takes focus
function keepOnTop() {
  if (settings.alwaysOnTop && widgetWin && !widgetWin.isDestroyed() && widgetWin.isVisible()) widgetWin.moveTop();
}

function createWidget() {
  widgetLayout = dockedToTaskbar() ? 'taskbar' : 'card';
  widgetWin = new BrowserWindow({
    ...widgetBoundsForLayout(), useContentSize: true,
    frame: false, transparent: true, hasShadow: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
    skipTaskbar: true, show: false, title: 'Clock me Out widget',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
  });
  applyOnTop();
  widgetWin.loadFile(path.join(__dirname, 'ui', 'widget.html'));
  widgetWin.webContents.on('did-finish-load', () => { if (lastView) widgetWin.webContents.send('widget:view', lastView); });
  widgetWin.once('ready-to-show', () => { if (settings.widgetVisible) widgetWin.showInactive(); });
  let moveTimer = null;
  widgetWin.on('move', () => { clearTimeout(moveTimer); moveTimer = setTimeout(snapToEdges, 300); });
  widgetWin.on('closed', () => { widgetWin = null; });
}

function setWidgetVisible(visible) {
  settings.widgetVisible = visible;
  saveSettings();
  if (!widgetWin || widgetWin.isDestroyed()) return createWidget();
  if (visible) widgetWin.showInactive();
  else widgetWin.hide();
}

function resetWidgetPos() {
  settings.widgetPos = null;
  settings.taskbarX = null;
  saveSettings();
  relayoutWidget();
}

// ---------- menus ----------
function menuTemplate() {
  return [
    { label: 'Open Clock me Out', click: showMain },
    { type: 'separator' },
    { label: 'Show widget', type: 'checkbox', checked: settings.widgetVisible, click: (item) => setWidgetVisible(item.checked) },
    { label: 'Keep widget on top', type: 'checkbox', checked: settings.alwaysOnTop, click: (item) => { settings.alwaysOnTop = item.checked; saveSettings(); applyOnTop(); } },
    {
      label: 'Dock widget on taskbar', type: 'checkbox', checked: settings.dockTaskbar,
      click: (item) => { settings.dockTaskbar = item.checked; saveSettings(); relayoutWidget(); },
    },
    { label: 'Reset widget position', click: resetWidgetPos },
    { type: 'separator' },
    { label: 'Notifications', type: 'checkbox', checked: settings.notify, click: (item) => { settings.notify = item.checked; saveSettings(); } },
    {
      label: 'Start with system', type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin,
      click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked, args: ['--hidden'] }),
    },
    { type: 'separator' },
    { label: 'Quit', click: () => { app.isQuitting = true; app.quit(); } },
  ];
}

function createTray() {
  const size = IS_MAC ? 18 : 16;
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: size, height: size }));
  tray.setToolTip('Clock me Out');
  const popup = () => tray.popUpContextMenu(Menu.buildFromTemplate(menuTemplate()));
  if (process.platform === 'linux') {
    tray.setContextMenu(Menu.buildFromTemplate(menuTemplate()));
    tray.on('click', showMain);
    return;
  }
  tray.on('right-click', popup);
  tray.on('click', () => (IS_MAC ? popup() : setWidgetVisible(!settings.widgetVisible)));
  tray.on('double-click', showMain);
}

// ---------- IPC (widget only) ----------
const fromWidget = (event) => widgetWin && !widgetWin.isDestroyed() && event.sender === widgetWin.webContents;
let dragOrigin = null;

ipcMain.on('widget:drag', (event, { phase, sx, sy }) => {
  if (!fromWidget(event) || !Number.isFinite(sx) || !Number.isFinite(sy)) return;
  if (phase === 'start') {
    const [x, y] = widgetWin.getPosition();
    dragOrigin = { x, y, sx, sy };
  } else if (phase === 'move' && dragOrigin) {
    const y = widgetLayout === 'taskbar' ? dragOrigin.y : Math.round(dragOrigin.y + sy - dragOrigin.sy);
    widgetWin.setBounds({ x: Math.round(dragOrigin.x + sx - dragOrigin.sx), y, ...widgetSize() });
  } else {
    dragOrigin = null;
  }
});
ipcMain.on('widget:menu', (event) => { if (fromWidget(event)) Menu.buildFromTemplate(menuTemplate()).popup({ window: widgetWin }); });
ipcMain.on('widget:open', (event) => { if (fromWidget(event)) showMain(); });
ipcMain.on('widget:hide', (event) => { if (fromWidget(event)) setWidgetVisible(false); });

// ---------- lifecycle ----------
if (process.defaultApp && process.argv.length >= 2) app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, [path.resolve(process.argv[1])]);
else app.setAsDefaultProtocolClient(PROTOCOL);

app.on('open-url', (event, url) => { // macOS
  event.preventDefault();
  handleAuthUrl(url);
});

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    const authUrl = findAuthUrl(argv); // Windows/Linux deliver the protocol link as an argument
    if (authUrl) handleAuthUrl(authUrl);
    else showMain();
  });
  app.on('before-quit', () => { app.isQuitting = true; });
  app.on('window-all-closed', () => { /* stay alive in the tray */ });
  app.on('activate', showMain);

  app.whenReady().then(() => {
    app.setAppUserModelId('app.clockmeout.desktop');
    loadSettings();
    // Google sign-in rejects user agents that announce Electron
    session.defaultSession.setUserAgent(app.userAgentFallback.replace(/\s(Electron|clock-me-out-desktop)\/\S+/g, ''));
    session.defaultSession.setPermissionRequestHandler((_wc, permission, done) => done(permission === 'notifications'));
    Menu.setApplicationMenu(IS_MAC ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null);

    screen.on('display-metrics-changed', relayoutWidget);
    createMain(!STARTED_HIDDEN);
    createWidget();
    createTray();
    refresh().then(tick);
    setInterval(refresh, POLL_MS);
    setInterval(tick, 1000);
    setInterval(keepOnTop, 300);
  });
}
