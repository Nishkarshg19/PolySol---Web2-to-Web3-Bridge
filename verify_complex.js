const fs = require('fs');
const path = require('path');

async function testTranspilation() {
    const javaCode = fs.readFileSync(path.join(__dirname, 'test-examples', 'ComplexDAO.java'), 'utf8');
    
    console.log("Testing Java Transpilation for ComplexDAO...");
    
    const response = await fetch("http://localhost:3001/api/transpile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
            code: javaCode, 
            language: 'java', 
            targetLanguage: 'solidity' 
        }),
    });

    const data = await response.json();
    if (response.ok) {
        fs.writeFileSync(path.join(__dirname, 'debug_out.sol'), data.output);
        console.log("✅ Solidity Output saved to debug_out.sol");
        console.log("-------------------");
        console.log(data.output.substring(0, 500) + "...");
        console.log("-------------------");
        
        console.log("\nTesting Solidity to Rust Transpilation...");
        const rustResponse = await fetch("http://localhost:3001/api/transpile", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ 
                code: data.output, 
                language: 'solidity', 
                targetLanguage: 'rust' 
            }),
        });
        
        const rustData = await rustResponse.json();
        if (rustResponse.ok) {
            console.log("✅ Rust Output:");
            console.log(rustData.output);
        } else {
            console.log("❌ Rust Error:", rustData.error);
        }
    } else {
        console.log("❌ Solidity Error:", data.error);
    }
}

testTranspilation();
