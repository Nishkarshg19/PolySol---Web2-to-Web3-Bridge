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

    // Business Logic: Withdrawal with Access Control
    async releaseFunds(payee, amount) {
        // Access Control (onlyAdmin modifier)
        if (msg.sender !== this.admin) throw new Error("Unauthorized");

        const available = this.deposits.get(payee) || 0;
        if (amount > available) throw new Error("Insufficient funds in escrow");

        // Update State
        this.deposits.set(payee, available - amount);
        this.balances.set(payee, (this.balances.get(payee) || 0) + amount);

        return true;
    }

    // View Function
    getBalance(account) {
        return this.balances.get(account) || 0;
    }
}
`;

fetch('http://localhost:3000/api/transpile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
        code: testCode,
        language: 'javascript',
        targetLanguage: 'solidity'
    })
})
.then(r => r.text())
.then(data => fs.writeFileSync('out_js_escrow3.json', data, 'utf-8'))
.catch(e => console.error(e));
