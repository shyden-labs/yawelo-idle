/**
 * The screens downloaded only when first opened (#130 slice d), behind one
 * module so a test can stand in a download that fails (#1510).
 */
export const loadPlay = () => import('./Play.svelte');
export const loadSettings = () => import('./SettingsDialog.svelte');
