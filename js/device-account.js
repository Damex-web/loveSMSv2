const ACCOUNT_MARKER = "loveSmsHasAccount";

export function hasDeviceAccount() {
  try {
    return window.localStorage.getItem(ACCOUNT_MARKER) === "true";
  } catch (error) {
    console.warn("Unable to read this device's account status:", error);
    return false;
  }
}

export function rememberDeviceAccount() {
  try {
    window.localStorage.setItem(ACCOUNT_MARKER, "true");
  } catch (error) {
    console.warn("Unable to save this device's account status:", error);
  }
}
