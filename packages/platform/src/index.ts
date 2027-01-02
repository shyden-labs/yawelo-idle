export {
  PLATFORM_MEMBERS,
  type HapticStrength,
  type LocalNotification,
  type Outcome,
  type Platform,
  type PlatformAchievements,
  type PlatformEntitlements,
  type PlatformHaptics,
  type PlatformLifecycle,
  type PlatformNotifications,
  type PlatformShare,
  type PlatformStorage,
  type ShareRequest,
  type Unsubscribe,
} from './platform.ts';
export { createWebPlatform, webPlatform, type WebHost } from './web.ts';
export {
  MAX_SFX_VOICES,
  createWebAudio,
  type AudioChannel,
  type AudioHost,
  type PlatformAudio,
} from './audio.ts';
export type {
  DesktopBridge,
  DesktopEvent,
  DesktopEventChannel,
  DesktopRequest,
  DesktopRequestChannel,
  DesktopResponses,
} from './desktop-bridge.ts';
