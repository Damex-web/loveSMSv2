const messageTimers = new WeakMap();
const messageExpiryCallbacks = new WeakMap();
const MESSAGE_DURATION = 5000;

export function showTimedMessage(
  element,
  message,
  type,
  baseClass = "auth-message",
  onExpire,
) {
  if (!element) {
    return;
  }

  const existingTimer = messageTimers.get(element);
  if (existingTimer) {
    window.clearTimeout(existingTimer);

    const existingCallback = messageExpiryCallbacks.get(element);
    messageExpiryCallbacks.delete(element);
    if (existingCallback) {
      existingCallback();
    }
  }

  element.textContent = message;
  element.className = baseClass + " show " + type;
  element.setAttribute("role", type === "error" ? "alert" : "status");
  element.setAttribute("aria-live", type === "error" ? "assertive" : "polite");

  if (typeof onExpire === "function") {
    messageExpiryCallbacks.set(element, onExpire);
  }

  if (type === "info") {
    messageTimers.delete(element);
    return;
  }

  const timer = window.setTimeout(function () {
    element.textContent = "";
    element.className = baseClass;
    messageTimers.delete(element);
    const expiryCallback = messageExpiryCallbacks.get(element);
    messageExpiryCallbacks.delete(element);
    if (expiryCallback) {
      expiryCallback();
    }
  }, MESSAGE_DURATION);

  messageTimers.set(element, timer);
}

export function clearTimedMessage(element, baseClass = "auth-message") {
  if (!element) {
    return;
  }

  const timer = messageTimers.get(element);
  if (timer) {
    window.clearTimeout(timer);
    messageTimers.delete(element);
  }

  const expiryCallback = messageExpiryCallbacks.get(element);
  messageExpiryCallbacks.delete(element);
  if (expiryCallback) {
    expiryCallback();
  }

  element.textContent = "";
  element.className = baseClass;
}

export function showTimedNotification(message, type) {
  const notification = document.createElement("div");
  notification.className = "app-notification " + type;
  notification.textContent = message;
  notification.setAttribute("role", type === "error" ? "alert" : "status");
  notification.setAttribute("aria-live", type === "error" ? "assertive" : "polite");
  document.body.appendChild(notification);

  window.setTimeout(function () {
    notification.remove();
  }, MESSAGE_DURATION);
}
