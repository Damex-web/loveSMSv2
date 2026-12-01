const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

test("template IDs are unique", function () {
  const source = fs.readFileSync(
    path.join(__dirname, "..", "js", "template-data.js"),
    "utf8",
  );
  const context = { window: {} };

  vm.runInNewContext(source, context);

  const templates = context.window.loveTemplates;
  const templateIds = templates.map(function (template) {
    return template.id;
  });

  assert.equal(new Set(templateIds).size, templateIds.length);
});

test("each template category has three templates", function () {
  const source = fs.readFileSync(
    path.join(__dirname, "..", "js", "template-data.js"),
    "utf8",
  );
  const context = { window: {} };

  vm.runInNewContext(source, context);

  const categories = [
    "love",
    "birthday",
    "apology",
    "friendship",
    "anniversary",
    "celebration",
  ];

  categories.forEach(function (category) {
    const categoryTemplates = context.window.loveTemplates.filter(
      function (template) {
        return template.category === category;
      },
    );

    assert.equal(categoryTemplates.length, 3);
  });
});

test("templates from the same category are not adjacent", function () {
  const source = fs.readFileSync(
    path.join(__dirname, "..", "js", "template-data.js"),
    "utf8",
  );
  const context = { window: {} };

  vm.runInNewContext(source, context);

  const templates = context.window.loveTemplates;

  for (let index = 1; index < templates.length; index += 1) {
    assert.notEqual(templates[index].category, templates[index - 1].category);
  }
});
