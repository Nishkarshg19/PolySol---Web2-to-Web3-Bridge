const solc = require('solc');

const sourceCode = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;
contract SimpleEscrow {
    uint256 public admin;
    mapping(uint256 => uint256) public balances;
    mapping(uint256 => uint256) public deposits;
    bool public isLocked;
    
    function deposit(uint256 sender, uint256 amount) public view  {
        if (amount <= 0) require(false, "Amount must be greater than 0");
        
        uint256 currentBalance = deposits[sender];
        deposits[sender] = currentBalance + amount;
        
        /* console.log */(string(abi.encodePacked("", amount, " tokens locked for ", sender, "")));
    }
    
    function releaseFunds(uint256 payee, uint256 amount) public view  {
        // Access Control (onlyAdmin modifier)
        if (msg.sender != address(uint160(admin))) require(false, "Unauthorized");

        uint256 available = deposits[payee];
        if (amount > available) require(false, "Insufficient funds in escrow");

        // Update State
        deposits[payee] = available - amount;
        balances[payee] = (balances[payee] + amount);

        // return true; // View functions usually dont need this if they don't declare returns
    }
    
    function getBalance(uint256 account) public view returns (uint256) {
        return balances[account];
    }
}`;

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
