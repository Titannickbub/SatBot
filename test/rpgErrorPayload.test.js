const assert = require("node:assert/strict");
const test = require("node:test");
const makeRpgErrorPayload = require("../functions/rpgErrorPayload");

test("RPG error responses recommend recovery commands and platform buttons", () => {
    const error = new Error("Monte uma equipe com 1 a 3 personagens usando o comando equipe.");
    const discord = makeRpgErrorPayload(
        { platform: "discord", prefix: "?" },
        error,
        "challenge"
    );
    assert.match(discord.embed.description, /Monte uma equipe/);
    assert.match(discord.embed.description, /\?equipe .*id1.*id2.*id3/);
    assert.ok(discord.components.flatMap(row => row.components).some(button =>
        button.data.custom_id === "equipe:open"
    ));
    assert.ok(discord.components.flatMap(row => row.components).some(button =>
        button.data.custom_id === "catalogo:page:1"
    ));

    const telegram = makeRpgErrorPayload(
        { platform: "telegram", prefix: "!" },
        error,
        "team"
    );
    assert.match(telegram.text, /!equipe &lt;id1&gt;/);
    assert.ok(telegram.reply_markup.inline_keyboard.flat().some(button =>
        button.callback_data === "equipe:open"
    ));

    const whatsapp = makeRpgErrorPayload(
        { platform: "whatsapp", prefix: "!" },
        error,
        "team"
    );
    assert.match(whatsapp.text, /!catalogo/);
    assert.match(whatsapp.text, /!equipe <id1> \[id2\] \[id3\]/);
    assert.equal("reply_markup" in whatsapp, false);
});

test("missing team guidance explains how to choose a starter and configure a team", () => {
    const payload = makeRpgErrorPayload(
        { platform: "whatsapp", prefix: "!" },
        new Error("Você ainda não possui uma equipe configurada."),
        "noTeam"
    );

    assert.match(payload.text, /!catalogo/);
    assert.match(payload.text, /!equipe <id1>/);
    assert.doesNotMatch(payload.text, /!desafiar/);
});
