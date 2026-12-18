declare global {
  interface Window {
    google?: any;
  }
}

const loadedKeys = new Map<string, Promise<void>>();

export function loadGoogleMapsScript(apiKey: string): Promise<void> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    return Promise.reject(new Error("Missing Google Maps API key"));
  }
  if (window.google?.maps) {
    return Promise.resolve();
  }
  const existing = loadedKeys.get(cleanKey);
  if (existing) {
    return existing;
  }

  const promise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(cleanKey)}&language=ar&region=IQ`;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.maps) {
        resolve();
      } else {
        loadedKeys.delete(cleanKey);
        reject(new Error("Google Maps SDK did not initialize"));
      }
    };
    script.onerror = () => {
      loadedKeys.delete(cleanKey);
      reject(new Error("Failed to load Google Maps script"));
    };
    document.head.appendChild(script);
  });

  loadedKeys.set(cleanKey, promise);
  return promise;
}
