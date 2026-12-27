// Android app only (Capacitor). In a browser window.Capacitor is absent and this does nothing.
(function () {
  const cap = window.Capacitor;
  if (!cap || !cap.isNativePlatform || !cap.isNativePlatform()) return;
  const App = cap.Plugins && cap.Plugins.App;
  if (!App) return;
  document.body.classList.add('nativeApp');
  const shown = id => !$(id).classList.contains('hidden');
  let lastBack = 0;
  // The Back button closes whatever is open first, then clears a selection, and only then leaves the game.
  App.addListener('backButton', () => {
    if (shown('#popup')) return hidePopup();
    if (shown('#fbOv')) return $('#fbCancel').click();
    for (const id of ['#helpOv', '#diploOv']) if (shown(id)) return $(id).classList.add('hidden');
    if (G && !shown('#startOv') && (sel.ids.size || buildType || attackerId)) {
      buildType = null; attackerId = null; sel.ids.clear(); refresh(); return;
    }
    const now = Date.now();
    if (now - lastBack < 2000) return App.exitApp();
    lastBack = now;
    toast(G && !G.over ? 'Press Back again to leave. Unsaved progress will be lost.' : 'Press Back again to leave.', 2000);
  });
})();
