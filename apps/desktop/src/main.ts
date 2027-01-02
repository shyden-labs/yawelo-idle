import { app, BrowserWindow } from 'electron';

/**
 * The desktop shell's main process (#256). A stub: it opens a blank window,
 * so the end-to-end suite can be read failing before the shell is written.
 */
void app.whenReady().then(() => {
  const window = new BrowserWindow({ width: 1280, height: 800 });
  void window.loadURL('about:blank');
});
app.on('window-all-closed', () => {
  app.quit();
});
