const messageTimers = new WeakMap();
const messageExpiryCallbacks = new WeakMap();
const notificationTimers = new WeakMap();
const notificationExpiryCallbacks = new WeakMap();
const notificationKeys = new Map();
const notificationKeyByElement = new WeakMap();
const activeInfoNotifications = new Set();
const MESSAGE_DURATION = 5000;
let notificationContainer;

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

export function showInlineMessage(
  element,
  message,
  type,
  baseClass = "auth-message",
) {
  if (!element) {
    return;
  }

  clearTimedMessage(element, baseClass);
  element.textContent = message;
  element.className = baseClass + " show " + type;
  element.setAttribute("role", type === "error" ? "alert" : "status");
  element.setAttribute("aria-live", type === "error" ? "assertive" : "polite");
}

function getNotificationContainer() {
  if (notificationContainer && notificationContainer.isConnected) {
    return notificationContainer;
  }

  notificationContainer = document.createElement("div");
  notificationContainer.className = "app-notifications";
  notificationContainer.setAttribute("role", "region");
  notificationContainer.setAttribute("aria-label", "Notifications");
  document.body.appendChild(notificationContainer);

  return notificationContainer;
}

function dismissNotification(notification) {
  const timer = notificationTimers.get(notification);

  if (timer) {
    window.clearTimeout(timer);
    notificationTimers.delete(notification);
  }

  notification.remove();

  const key = notificationKeyByElement.get(notification);
  if (key && notificationKeys.get(key) === notification) {
    notificationKeys.delete(key);
  }

  activeInfoNotifications.delete(notification);

  const onExpire = notificationExpiryCallbacks.get(notification);
  notificationExpiryCallbacks.delete(notification);

  if (onExpire) {
    onExpire();
  }
}

function dismissActiveInfoNotifications() {
  Array.from(activeInfoNotifications).forEach(dismissNotification);
}

export function showTimedNotification(message, type, onExpire, key) {
  if (type !== "info") {
    dismissActiveInfoNotifications();
  }

  if (key && notificationKeys.has(key)) {
    dismissNotification(notificationKeys.get(key));
  }

  const notification = document.createElement("div");
  notification.className = "app-notification " + type;
  const messageText = document.createElement("p");
  messageText.className = "app-notification-message";
  messageText.textContent = message;

  const dismissButton = document.createElement("button");
  dismissButton.type = "button";
  dismissButton.className = "app-notification-dismiss";
  dismissButton.setAttribute("aria-label", "Dismiss notification");
  dismissButton.textContent = "×";
  dismissButton.addEventListener("click", function () {
    dismissNotification(notification);
  });

  notification.append(messageText, dismissButton);
  notification.setAttribute("role", type === "error" ? "alert" : "status");
  notification.setAttribute(
    "aria-live",
    type === "error" ? "assertive" : "polite",
  );

  if (typeof onExpire === "function") {
    notificationExpiryCallbacks.set(notification, onExpire);
  }

  if (key) {
    notificationKeys.set(key, notification);
    notificationKeyByElement.set(notification, key);
  }

  getNotificationContainer().appendChild(notification);

  if (type === "info") {
    activeInfoNotifications.add(notification);
    return;
  }

  const timer = window.setTimeout(function () {
    dismissNotification(notification);
  }, MESSAGE_DURATION);

  notificationTimers.set(notification, timer);
}
