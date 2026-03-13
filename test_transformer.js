const { Transformer } = require('polysol-js-core');
const fs = require('fs');

const testCode = `
class SimpleEscrow {
    constructor(adminAddress) {}

    // Equivalent to a 'payable' function in Solidity
    async deposit(sender, amount) {}
}
`;

const transformer = new Transformer();
const ir = transformer.transform(testCode);
console.log(JSON.stringify(ir, null, 2));
