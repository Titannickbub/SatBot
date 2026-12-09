const assert = require("node:assert/strict");
const http = require("node:http");
const { once } = require("node:events");
const test = require("node:test");
const webServer = require("../functions/webServer");

function get(server, pathname) {
    return new Promise((resolve, reject) => {
        const request = http.get({
            hostname: "127.0.0.1",
            port: server.address().port,
            path: pathname
        }, response => {
            const chunks = [];
            response.on("data", chunk => chunks.push(chunk));
            response.on("end", () => resolve({
                status: response.statusCode,
                contentType: response.headers["content-type"],
                body: Buffer.concat(chunks)
            }));
        });
        request.on("error", reject);
    });
}

test("web pages include the brand theme and favicon, and favicon routes serve the supplied PNG", async t => {
    const server = webServer.start({ port: 0 });
    assert.ok(server);
    t.after(() => new Promise(resolve => server.close(resolve)));
    await once(server, "listening");

    const page = await get(server, "/");
    const favicon = await get(server, "/favicon.png");

    assert.equal(page.status, 200);
    assert.match(page.contentType, /^text\/html/);
    assert.match(page.body.toString("utf8"), /href="\/favicon\.png"/);
    assert.match(page.body.toString("utf8"), /satbot-default-brand-theme/);
    assert.match(page.body.toString("utf8"), /#cf4cf2/);
    assert.match(page.body.toString("utf8"), /--satbot-accent-alt:#a43bc7/);
    assert.match(page.body.toString("utf8"), /\.feature-icon\{border-color:#d34df044!important;background:#d34df01a!important;color:#edb9f4!important\}/);
    assert.match(page.body.toString("utf8"), /\.button:hover\{border-color:#d34df0!important;background-color:#d34df018!important\}/);
    assert.match(page.body.toString("utf8"), /body:not\(\[style\]\):not\(\[data-profile-background\]\)/);
    assert.match(page.body.toString("utf8"), /\.local-hero:not\(\[style\]\):not\(\.profile-themed-background\):not\(\.profile-outline\)/);
    assert.equal(favicon.status, 200);
    assert.match(favicon.contentType, /^image\/png/);
    assert.deepEqual(favicon.body.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
});
