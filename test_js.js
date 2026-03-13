const testCode = `
class AdvancedMath {
    multiply(a, b) {
        let result = 0;
        for(let i=0; i<b; i++) {
            result += a;
        }
        return result;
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
.then(r => r.json())
.then(data => console.log(JSON.stringify(data, null, 2)))
.catch(e => console.error(e));
