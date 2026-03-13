const fs = require('fs');

const testCode = `
class SimpleEscrow {
    constructor(adminAddress) {
        // State Variables
        this.admin = adminAddress;
        this.balances = new Map(); // Mapping(address => uint256)
        this.deposits = new Map(); // Mapping(address => uint256)
        this.isLocked = false;     // Boolean flag
    }

    // Equivalent to a 'payable' function in Solidity
    async deposit(sender, amount) {
        if (amount <= 0) throw new Error("Amount must be greater than 0");
        
        const currentBalance = this.deposits.get(sender) || 0;
        this.deposits.set(sender, currentBalance + amount);
        
        console.log(\`\${amount} tokens locked for \${sender}\`);
    }
}
`;

function stripMethodBodiesForParser(source) {
    let result = "";
    let braceDepth = 0;
    let inString = false;
    let stringChar = '';
    let isClass = source.includes('class ');
    const targetDepth = isClass ? 2 : 1;

    for (let i = 0; i < source.length; i++) {
        const char = source[i];
        
        if ((char === '"' || char === "'" || char === "\`") && source[i-1] !== '\\\\') {
            if (!inString) {
                inString = true;
                stringChar = char;
            } else if (stringChar === char) {
                inString = false;
            }
        }

        if (!inString) {
            if (char === '{') {
                braceDepth++;
                if (braceDepth <= targetDepth) result += char;
                continue;
            } else if (char === '}') {
                if (braceDepth <= targetDepth) result += char;
                braceDepth--;
                continue;
            }
        }

        if (braceDepth >= targetDepth) {
            if (char === '\\n') result += char;
        } else {
            result += char;
        }
    }
    return result;
}

fs.writeFileSync('out_strip.txt', stripMethodBodiesForParser(testCode), 'utf8');
