const fs = require('fs');

const testCode = `
class SimpleEscrow {
    private address admin;
    private HashMap<address, uint256> balances;
    private HashMap<address, uint256> deposits;
    private boolean isLocked;

    public SimpleEscrow(address adminAddress) {
        this.admin = adminAddress;
        this.balances = new HashMap<>();
        this.deposits = new HashMap<>();
        this.isLocked = false;
    }

    public void deposit(address sender, uint256 amount) {
        if (amount <= 0) {
            throw new Error("Amount must be greater than 0");
        }
        uint256 currentBalance = this.deposits.get(sender);
        this.deposits.put(sender, currentBalance + amount);
    }

    public boolean releaseFunds(address payee, uint256 amount) {
        if (msg.sender != this.admin) {
            throw new Error("Unauthorized");
        }
        uint256 available = this.deposits.get(payee);
        if (amount > available) {
            throw new Error("Insufficient funds");
        }
        this.deposits.put(payee, available - amount);
        this.balances.put(payee, this.balances.get(payee) + amount);
        return true;
    }
}
`;

// Test Solidity
fetch('http://localhost:3000/api/transpile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
        code: testCode,
        language: 'java',
        targetLanguage: 'solidity'
    })
})
.then(r => r.json())
.then(data => fs.writeFileSync('out_java_sol.json', JSON.stringify(data, null, 2), 'utf-8'))
.catch(e => console.error(e));

// Test Rust
fetch('http://localhost:3000/api/transpile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
        code: testCode,
        language: 'java',
        targetLanguage: 'rust'
    })
})
.then(r => r.json())
.then(data => fs.writeFileSync('out_java_rust.json', JSON.stringify(data, null, 2), 'utf-8'))
.catch(e => console.error(e));
