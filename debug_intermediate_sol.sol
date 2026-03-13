// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;
contract AccessManager {
    mapping(bytes32 => mapping(address => bool)) public hasRole;
    bytes32 public roles_ADMIN;
    bytes32 public roles_EDITOR;
    bytes32 public roles_USER;
    function _grantRole(uint256 role, uint256 account) public {
        if (!hasRole[role]) {
            hasRole[role] ;
        }
        hasRole[role][account] = true;
    }
    function addEditor(uint256 adminAccount, uint256 newEditorAccount) public {
        // Check if the caller is an Admin
        if (!hasRole[roles_ADMIN][adminAccount]) {
            require(false, "Access Denied: Caller is not an Admin");
        }

        _grantRole(roles_EDITOR, newEditorAccount);
    }
    function publishContent(uint256 account, uint256 contentId) public {
        uint256 isEditor = hasRole[roles_EDITOR][account];
        uint256 isAdmin = hasRole[roles_ADMIN][account];

        if (!isEditor && !isAdmin) {
            require(false, "Unauthorized: Requires Editor or Admin role");
        }
    }
}