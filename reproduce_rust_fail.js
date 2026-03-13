const fs = require('fs');

const testCode = `
class MockOracle {
    private address owner;
    private HashMap<string, uint256> prices;

    public MockOracle() {
        this.owner = msg.sender;
        this.prices = new HashMap<>();
    }

    public void updatePrice(string symbol, uint256 price) {
        if (msg.sender != this.owner) {
            throw new Error("Only owner can update price");
        }
        this.prices.put(symbol, price);
    }

    public uint256 getPrice(string symbol) {
        return this.prices.get(symbol);
    }
}
`;

// Test Rust output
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
.then(data => {
    fs.writeFileSync('repro_rust_out.json', JSON.stringify(data, null, 2), 'utf-8');
    if (data.error) {
        console.log("Transpilation failed as expected (for debugging):");
        console.log(data.error);
    } else {
        console.log("Transpilation succeeded unexpectedly.");
        console.log("Solidity output length:", data.output ? data.output.length : 0);
    }
})
.catch(e => console.error("Fetch Error:", e));
