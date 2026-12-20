import { useEffect, useState, useCallback } from "react";

/**
 * Captures the browser's "beforeinstallprompt" event so Pumpkin can offer its
 * own "Install Pumpkin" button instead of waiting for a browser-native UI.
 * Resolves to canInstall=false on browsers/platforms that never fire the
 * event (Safari, iOS, native Capacitor shells, already-installed apps).
 */
export default function useInstallPrompt() {
  const [deferredEvent, setDeferredEvent] = useState(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const onBeforeInstall = (event) => {
      event.preventDefault();
      setDeferredEvent(event);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredEvent(null);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferredEvent) return null;
    deferredEvent.prompt();
    const choice = await deferredEvent.userChoice.catch(() => null);
    setDeferredEvent(null);
    return choice?.outcome || null;
  }, [deferredEvent]);

  return { canInstall: Boolean(deferredEvent) && !installed, promptInstall };
}
