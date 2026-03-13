const fs = require('fs');

const testCode = `
class AccessManager {
    constructor(initialAdmin) {
        // State Variables
        this.roles = {
            ADMIN: "0xADMIN_ROLE_HASH",
            EDITOR: "0xEDITOR_ROLE_HASH",
            USER: "0xUSER_ROLE_HASH"
        };
        
        // Mapping: Role => (Address => Boolean)
        this.hasRole = new Map(); 
        
        // Initialize the creator as the Super Admin
        this._grantRole(this.roles.ADMIN, initialAdmin);
    }

    // Internal helper (Private function)
    _grantRole(role, account) {
        if (!this.hasRole.has(role)) {
            this.hasRole.set(role, new Set());
        }
        this.hasRole.get(role).add(account);
    }

    // Administrative Transaction: Assigning a new Editor
    async addEditor(adminAccount, newEditorAccount) {
        // Check if the caller is an Admin
        if (!this.hasRole.get(this.roles.ADMIN)?.has(adminAccount)) {
            throw new Error("Access Denied: Caller is not an Admin");
        }

        this._grantRole(this.roles.EDITOR, newEditorAccount);
        console.log(\`Role EDITOR granted to \${newEditorAccount}\`);
    }

    // Restricted Logic: Only Editors can "Publish"
    async publishContent(account, contentId) {
        const isEditor = this.hasRole.get(this.roles.EDITOR)?.has(account);
        const isAdmin = this.hasRole.get(this.roles.ADMIN)?.has(account);

        if (!isEditor && !isAdmin) {
            throw new Error("Unauthorized: Requires Editor or Admin role");
        }

        console.log(\`Content \${contentId} published by \${account}\`);
    }
}
`;

// Test Rust output
fetch('http://localhost:3001/api/transpile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
        code: testCode,
        language: 'javascript',
        targetLanguage: 'rust'
    })
})
.then(r => r.json())
.then(data => {
    fs.writeFileSync('out_rbac_rust.json', JSON.stringify(data, null, 2), 'utf-8');
    if (data.error) {
        console.error("Transpilation failed:");
        console.error(data.error);
    } else {
        console.log("Transpilation succeeded!");
        console.log("Output summary:", data.output.substring(0, 100) + "...");
    }
})
.catch(e => console.error("Fetch Error:", e));
