const assert = require("node:assert/strict");
const test = require("node:test");
const { injectBrowserDialogs } = require("../functions/browserDialogs");

test("styled browser dialogs inject cross-browser confirm, prompt, and alert controls", () => {
    const html = injectBrowserDialogs("<!doctype html><html><body><main>Page</main></body></html>");
    const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];

    assert.ok(script);
    assert.ok(html.indexOf("styled-dialog-backdrop") < html.indexOf("</body>"));
    assert.match(script, /showStyledConfirm/);
    assert.match(script, /showStyledPrompt/);
    assert.match(script, /showStyledAlert/);
    assert.doesNotMatch(script, /\bNotification\b|window\.(?:alert|confirm|prompt)\s*\(/);
    assert.doesNotThrow(() => new Function(script));
});

test("styled browser dialogs fail clearly for non-HTML input", () => {
    assert.throws(() => injectBrowserDialogs("not a page"), /instalar os diálogos estilizados/i);
});
