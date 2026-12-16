const MAX_EXPRESSION_LENGTH = 128;
const MAX_TOKEN_COUNT = 64;
const MAX_NESTING_DEPTH = 16;

class CalculatorInputError extends Error {}

function tokenize(expression) {
    if (typeof expression !== "string" || !expression.trim()) {
        throw new CalculatorInputError("Informe uma expressão para calcular.");
    }
    if (expression.length > MAX_EXPRESSION_LENGTH) {
        throw new CalculatorInputError("A conta é muito longa.");
    }

    const tokens = [];
    let offset = 0;
    while (offset < expression.length) {
        const remaining = expression.slice(offset);
        const whitespace = remaining.match(/^\s+/);
        if (whitespace) {
            offset += whitespace[0].length;
            continue;
        }

        const number = remaining.match(/^(?:(?:\d+(?:[.,]\d*)?)|(?:[.,]\d+))/);
        if (number) {
            const value = Number(number[0].replace(",", "."));
            if (!Number.isFinite(value)) {
                throw new CalculatorInputError("Um dos números não é válido.");
            }
            tokens.push({ type: "number", value });
            offset += number[0].length;
        } else {
            const identifier = remaining.match(/^[a-z]+/i);
            if (identifier) {
                const name = identifier[0].toLowerCase();
                if (name === "x") {
                    tokens.push({ type: "symbol", value: "*" });
                } else if (["sqrt", "raiz"].includes(name)) {
                    tokens.push({ type: "function", value: name });
                } else {
                    throw new CalculatorInputError(`Função não reconhecida: ${identifier[0]}.`);
                }
                offset += identifier[0].length;
            } else {
                const character = expression[offset];
                const operator = {
                    "×": "*",
                    "x": "*",
                    "X": "*",
                    "÷": "/",
                    "−": "-"
                }[character] || character;
                if (!["+", "-", "*", "/", "%", "(", ")", "√"].includes(operator)) {
                    throw new CalculatorInputError(`Símbolo não reconhecido: ${character}.`);
                }
                tokens.push({ type: "symbol", value: operator });
                offset += 1;
            }
        }

        if (tokens.length > MAX_TOKEN_COUNT) {
            throw new CalculatorInputError("A conta tem operações demais.");
        }
    }

    return tokens;
}

class CalculatorParser {
    constructor(tokens) {
        this.tokens = tokens;
        this.position = 0;
        this.nestingDepth = 0;
    }

    parse() {
        const result = this.parseAddition();
        if (this.position !== this.tokens.length) {
            throw new CalculatorInputError("Confira a posição dos números e operadores.");
        }
        return result.value;
    }

    parseAddition() {
        let left = this.parseMultiplication();
        while (this.match("+") || this.match("-")) {
            const operator = this.consume().value;
            const right = this.parseMultiplication();
            const rightValue = right.isPercent && !left.isPercent
                ? left.value * right.value
                : right.value;
            left = {
                value: this.checkedResult(
                    operator === "+" ? left.value + rightValue : left.value - rightValue
                ),
                isPercent: false
            };
        }
        return left;
    }

    parseMultiplication() {
        let left = this.parseUnary();
        while (this.match("*") || this.match("/")) {
            const operator = this.consume().value;
            const right = this.parseUnary();
            if (operator === "/" && right.value === 0) {
                throw new CalculatorInputError("Não é possível dividir por zero.");
            }
            left = {
                value: this.checkedResult(
                    operator === "*" ? left.value * right.value : left.value / right.value
                ),
                isPercent: false
            };
        }
        return left;
    }

    parseUnary() {
        if (this.match("+") || this.match("-")) {
            const operator = this.consume().value;
            const value = this.parseUnary();
            return {
                ...value,
                value: operator === "-" ? -value.value : value.value
            };
        }
        if (this.match("√")) {
            this.consume();
            return this.squareRoot(this.parseUnary());
        }
        if (this.peek()?.type === "function") {
            this.consume();
            this.expect("(");
            const value = this.parseAddition();
            this.expect(")");
            return this.squareRoot(value);
        }
        return this.parsePostfix();
    }

    parsePostfix() {
        let result = this.parsePrimary();
        while (this.match("%")) {
            this.consume();
            result = {
                value: this.checkedResult(result.value / 100),
                isPercent: true
            };
        }
        return result;
    }

    parsePrimary() {
        const token = this.peek();
        if (token?.type === "number") {
            this.consume();
            return { value: token.value, isPercent: false };
        }
        if (this.match("(")) {
            this.nestingDepth += 1;
            if (this.nestingDepth > MAX_NESTING_DEPTH) {
                throw new CalculatorInputError("Há parênteses aninhados demais.");
            }
            this.consume();
            const result = this.parseAddition();
            this.expect(")");
            this.nestingDepth -= 1;
            return result;
        }
        throw new CalculatorInputError("Confira a expressão e tente novamente.");
    }

    squareRoot(result) {
        if (result.value < 0) {
            throw new CalculatorInputError("Não é possível calcular a raiz de um número negativo.");
        }
        return {
            value: this.checkedResult(Math.sqrt(result.value)),
            isPercent: result.isPercent
        };
    }

    checkedResult(value) {
        if (!Number.isFinite(value)) {
            throw new CalculatorInputError("O resultado não é um número válido.");
        }
        return value;
    }

    expect(value) {
        if (!this.match(value)) {
            throw new CalculatorInputError("Há parênteses sem correspondência.");
        }
        this.consume();
    }

    match(value) {
        return this.peek()?.value === value;
    }

    peek() {
        return this.tokens[this.position];
    }

    consume() {
        const token = this.peek();
        this.position += 1;
        return token;
    }
}

function evaluateExpression(expression) {
    return new CalculatorParser(tokenize(expression)).parse();
}

function formatResult(value) {
    const rounded = Number(value.toPrecision(12));
    return (Object.is(rounded, -0) ? "0" : String(rounded)).replace(".", ",");
}

module.exports = {
    name: "calc",
    aliases: ["calcular", "calculadora"],
    category: "utilitarios",
    description: `🧮 Calculadora para operações básicas, porcentagens, raízes e parênteses.

Exemplos:
{prefix}calc 1+1
{prefix}calc (2+3)*4
{prefix}calc 200+10%
{prefix}calc √(81)`,
    usage: "{prefix}calc <expressão>",

    async execute(message) {
        const expression = typeof message.getArgText === "function"
            ? message.getArgText(0).trim()
            : (message.args || []).join(" ").trim();
        if (!expression) {
            return message.reply({
                text: `❌ Informe uma expressão. Exemplo: ${message.prefix || "!"}calc 1+1.`
            });
        }
        try {
            const result = evaluateExpression(expression);
            return message.reply({ text: `🧮 Resultado: ${formatResult(result)}` });
        } catch (error) {
            if (!(error instanceof CalculatorInputError)) throw error;
            return message.reply({ text: `❌ ${error.message}` });
        }
    },

    _internals: {
        evaluateExpression,
        formatResult,
        CalculatorInputError
    }
};
