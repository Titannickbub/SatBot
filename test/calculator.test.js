const assert = require("node:assert/strict");
const test = require("node:test");
const calculatorCommand = require("../commands/utilitarios/calc");

const { evaluateExpression, formatResult } = calculatorCommand._internals;

test("calculator handles arithmetic, precedence, and parentheses", () => {
    assert.equal(evaluateExpression("1+1"), 2);
    assert.equal(evaluateExpression("10-3*2"), 4);
    assert.equal(evaluateExpression("(10-3)*2"), 14);
    assert.equal(evaluateExpression("8÷2×3"), 12);
    assert.equal(evaluateExpression("2x3"), 6);
    assert.equal(evaluateExpression("1,5 + 2.5"), 4);
});

test("calculator handles square roots and contextual percentages", () => {
    assert.equal(evaluateExpression("√(81)"), 9);
    assert.equal(evaluateExpression("raiz(2+7)"), 3);
    assert.equal(evaluateExpression("200+10%"), 220);
    assert.equal(evaluateExpression("200-10%"), 180);
    assert.equal(evaluateExpression("200*10%"), 20);
    assert.equal(formatResult(evaluateExpression("10%+20%")), "0,3");
});

test("calculator rejects invalid, unsafe, and undefined expressions", () => {
    for (const expression of [
        "1/0",
        "√(-1)",
        "2+",
        "2(3+4)",
        "process.exit()",
        "1e309"
    ]) {
        assert.throws(() => evaluateExpression(expression));
    }
});

test("calculator command accepts expressions containing spaces", async () => {
    let response;
    const message = {
        args: ["(2+3)", "*", "4"],
        getArgText: () => "(2+3) * 4",
        reply: async payload => {
            response = payload;
            return payload;
        }
    };

    await calculatorCommand.execute(message);
    assert.deepEqual(response, { text: "🧮 Resultado: 20" });
});

test("calculator command explains how to provide an expression", async () => {
    let response;
    await calculatorCommand.execute({
        prefix: "?",
        args: [],
        getArgText: () => "",
        reply: async payload => {
            response = payload;
            return payload;
        }
    });

    assert.match(response.text, /\?calc 1\+1/);
});
