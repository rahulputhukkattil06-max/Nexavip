import { GlobalSettings } from '../types';

export interface UnityNativeBridgeWindow extends Window {
  UnityAdsBridge?: {
    showRewardedAd?: (gameId: string, placementId: string, userId: string, sessionId: string) => void;
    isReady?: () => boolean;
  };
  Android?: {
    showUnityRewardedAd?: (gameId: string, placementId: string, userId: string, sessionId: string) => void;
  };
  webkit?: {
    messageHandlers?: {
      unityAds?: {
        postMessage: (payload: {
          action: string;
          gameId: string;
          placementId: string;
          userId: string;
          sessionId: string;
        }) => void;
      };
    };
  };
  onUnityAdCompleted?: (sessionId: string) => void;
  onUnityAdFailed?: (reason: string) => void;
}

export type AdBridgeMode = 'native-android' | 'native-ios' | 'native-js' | 'web-placement';

export function detectUnityBridgeMode(): AdBridgeMode {
  const w = window as UnityNativeBridgeWindow;
  if (w.UnityAdsBridge?.showRewardedAd) return 'native-js';
  if (w.Android?.showUnityRewardedAd) return 'native-android';
  if (w.webkit?.messageHandlers?.unityAds) return 'native-ios';
  return 'web-placement';
}

export function getActiveGameId(settings: GlobalSettings): string {
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua) && settings.unityIosGameId) {
    return settings.unityIosGameId;
  }
  return settings.unityAndroidGameId || settings.unityIosGameId || '';
}

export function triggerNativeUnityAd(
  settings: GlobalSettings,
  userId: string,
  sessionId: string
): boolean {
  const w = window as UnityNativeBridgeWindow;
  const gameId = getActiveGameId(settings);
  const placementId = settings.unityRewardedPlacementId || 'Rewarded_Android';

  if (w.UnityAdsBridge?.showRewardedAd) {
    w.UnityAdsBridge.showRewardedAd(gameId, placementId, userId, sessionId);
    return true;
  }
  if (w.Android?.showUnityRewardedAd) {
    w.Android.showUnityRewardedAd(gameId, placementId, userId, sessionId);
    return true;
  }
  if (w.webkit?.messageHandlers?.unityAds) {
    w.webkit.messageHandlers.unityAds.postMessage({
      action: 'showRewardedAd',
      gameId,
      placementId,
      userId,
      sessionId,
    });
    return true;
  }
  return false;
}
