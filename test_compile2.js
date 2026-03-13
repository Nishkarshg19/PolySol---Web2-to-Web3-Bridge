const solc = require('solc');
const fs = require('fs');

const sourceCode = JSON.parse(fs.readFileSync('out_js_escrow3.json', 'utf8')).output
    .replace('!==', '!=')
    .replace('return true;', ''); // manual patch for testing

const input = {
    language: 'Solidity',
    sources: {
        'Contract.sol': {
            content: sourceCode
        }
    },
    settings: {
        outputSelection: {
            '*': {
                '*': ['abi', 'evm.bytecode']
            }
        }
    }
};

const output = JSON.parse(solc.compile(JSON.stringify(input)));

if (output.errors) {
    const errors = output.errors.filter(e => e.severity === 'error');
    if (errors.length > 0) {
        console.error(errors.map(e => e.formattedMessage).join('\\n'));
        process.exit(1);
    }
}
console.log("Compiled successfully!");
