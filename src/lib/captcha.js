// Cloudflare Turnstile: a privacy-friendly CAPTCHA that is usually invisible.
// Enabled only when VITE_TURNSTILE_SITE_KEY is set.

export const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || null;

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let scriptPromise = null;

function loadTurnstile() {
  scriptPromise ??= new Promise((resolve, reject) => {
    if (window.turnstile) return resolve(window.turnstile);
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve(window.turnstile);
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error("Couldn't load the human check. Please check your connection and refresh."));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

/**
 * Runs a Turnstile check inside `container` and resolves with a one-time
 * token. The widget stays invisible unless Cloudflare needs the visitor to
 * click a checkbox.
 */
export async function getCaptchaToken(container) {
  const turnstile = await loadTurnstile();

  return new Promise((resolve, reject) => {
    let widgetId = null;
    const finish = (settle, value) => {
      // Remove after the callback returns; Turnstile dislikes removal mid-callback.
      setTimeout(() => widgetId !== null && turnstile.remove(widgetId), 0);
      settle(value);
    };

    widgetId = turnstile.render(container, {
      sitekey: TURNSTILE_SITE_KEY,
      action: "anonymous-signin", // shows up in Turnstile analytics
      appearance: "interaction-only",
      callback: (token) => finish(resolve, token),
      "error-callback": () => {
        finish(reject, new Error("The human check failed. Please refresh and try again."));
        return true; // handled
      },
      "timeout-callback": () =>
        finish(reject, new Error("The human check timed out. Please refresh and try again.")),
    });
  });
}
