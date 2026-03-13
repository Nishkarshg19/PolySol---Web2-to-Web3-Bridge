const fs = require('fs');

const testCode = `
class Calculator {
    public int add(int a, int b) {
        return a + b;
    }
}
`;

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
.then(data => fs.writeFileSync('out.json', JSON.stringify(data, null, 2), 'utf-8'))
.catch(e => console.error(e));
