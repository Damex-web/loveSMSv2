const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

class FakeElement {
  constructor(tagName) {
    this.tagName = tagName;
    this.attributes = {};
    this.children = [];
    this.listeners = {};
    this.parentNode = null;
    this.isConnected = false;
    this.className = "";
    this.textContent = "";
  }

  setAttribute(name, value) {
    this.attributes[name] = value;
  }

  append(...elements) {
    elements.forEach((element) => this.appendChild(element));
  }

  appendChild(element) {
    element.parentNode = this;
    element.isConnected = this.isConnected;
    this.children.push(element);
    return element;
  }

  addEventListener(type, callback) {
    this.listeners[type] = callback;
  }

  remove() {
    if (!this.parentNode) {
      return;
    }

    this.parentNode.children = this.parentNode.children.filter(
      (child) => child !== this,
    );
    this.parentNode = null;
    this.isConnected = false;
  }
}

function loadMessagesModule() {
  const source = fs
    .readFileSync(path.join(__dirname, "..", "js", "messages.js"), "utf8")
    .replace(/export function/g, "function");
  const pendingTimers = new Map();
  let nextTimerId = 1;
  const body = new FakeElement("body");
  body.isConnected = true;
  const context = {
    module: { exports: {} },
    document: {
      body,
      createElement: (tagName) => new FakeElement(tagName),
    },
    window: {
      setTimeout(callback) {
        const timerId = nextTimerId++;
        pendingTimers.set(timerId, callback);
        return timerId;
      },
      clearTimeout(timerId) {
        pendingTimers.delete(timerId);
      },
    },
  };

  vm.runInNewContext(
    source +
      "\nmodule.exports = { showInlineMessage, showTimedNotification };",
    context,
  );

  return { body, pendingTimers, messages: context.module.exports };
}

test("notifications share a region and can be dismissed accessibly", function () {
  const { body, pendingTimers, messages } = loadMessagesModule();
  let onExpireCalls = 0;

  messages.showTimedNotification("Saved successfully.", "success", function () {
    onExpireCalls += 1;
  });

  const region = body.children[0];
  const notification = region.children[0];
  const dismissButton = notification.children[1];

  assert.equal(region.attributes.role, "region");
  assert.equal(notification.attributes.role, "status");
  assert.equal(notification.children[0].textContent, "Saved successfully.");
  assert.equal(dismissButton.attributes["aria-label"], "Dismiss notification");

  dismissButton.listeners.click();

  assert.equal(region.children.length, 0);
  assert.equal(pendingTimers.size, 0);
  assert.equal(onExpireCalls, 1);
});

test("a keyed notification replaces the previous operation status", function () {
  const { body, pendingTimers, messages } = loadMessagesModule();

  messages.showTimedNotification("Saving...", "info", undefined, "draft-save");
  messages.showTimedNotification(
    "Saved successfully.",
    "success",
    undefined,
    "draft-save",
  );

  assert.equal(body.children.length, 1);
  assert.equal(body.children[0].children.length, 1);
  assert.equal(pendingTimers.size, 1);
  assert.equal(
    body.children[0].children[0].children[0].textContent,
    "Saved successfully.",
  );
});

test("info notifications persist until a result notification appears", function () {
  const { body, pendingTimers, messages } = loadMessagesModule();

  messages.showTimedNotification(
    "Saving your creation...",
    "info",
    undefined,
    "save",
  );

  const region = body.children[0];
  assert.equal(region.children.length, 1);
  assert.equal(pendingTimers.size, 0);

  messages.showTimedNotification("Your creation was saved.", "success");

  assert.equal(region.children.length, 1);
  assert.equal(
    region.children[0].children[0].textContent,
    "Your creation was saved.",
  );
  assert.equal(pendingTimers.size, 1);

  const errorCase = loadMessagesModule();
  errorCase.messages.showTimedNotification(
    "Uploading your photo...",
    "info",
    undefined,
    "media-upload",
  );
  errorCase.messages.showTimedNotification(
    "The upload failed.",
    "error",
    undefined,
    "media-upload",
  );

  assert.equal(errorCase.body.children[0].children.length, 1);
  assert.equal(
    errorCase.body.children[0].children[0].children[0].textContent,
    "The upload failed.",
  );
  assert.equal(errorCase.pendingTimers.size, 1);
});

test("inline errors remain visible without an auto-dismiss timer", function () {
  const { pendingTimers, messages } = loadMessagesModule();
  const inlineMessage = new FakeElement("p");

  messages.showInlineMessage(inlineMessage, "Unable to load.", "error");

  assert.equal(inlineMessage.className, "auth-message show error");
  assert.equal(inlineMessage.attributes.role, "alert");
  assert.equal(inlineMessage.textContent, "Unable to load.");
  assert.equal(pendingTimers.size, 0);
});
