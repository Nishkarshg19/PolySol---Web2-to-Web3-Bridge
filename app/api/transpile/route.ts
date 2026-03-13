import { NextResponse } from 'next/server';
import { Transformer, SolidityWriter, JavaParserAdapter } from 'polysol-js-core';
import solc from 'solc';
import { RustWriter } from '../../../lib/rust-writer';
import fs from 'fs';
import path from 'path';

// Local class removed in favor of @/lib/rust-writer

export async function POST(request: Request) {
    try {
        const { code, language, targetLanguage } = await request.json();

        if (!code.trim()) {
            return NextResponse.json({ error: 'Code is required' }, { status: 400 });
        }

        let outputIR: any;
        let finalOutput = "";

        if (language === 'solidity') {
            if (targetLanguage === 'solidity') {
                finalOutput = code;
            } else {
                // Default to Rust for Solidity source
                const ast = compileSolidityToAST(code);
                const writer = new RustWriter();
                finalOutput = writer.generate(ast);
            }
        } else if (language === 'java') {
            const parser = new JavaParserAdapter();
            const classMatch = code.match(/class\s+(\w+)/);
            let parseableCode = code;
            let className = "";

            if (classMatch) {
                className = classMatch[1];
                const constructorRegex = new RegExp(`(\\s|public|private|protected)\\s+(${className})\\s*\\(`, 'g');
                parseableCode = code.replace(constructorRegex, '$1 void $2(');
            }

            try {
                outputIR = parser.parse(parseableCode);
            } catch (err) {
                // Fallback: If Java parser fails on complex syntax
                const strippedCode = stripMethodBodiesForParser(parseableCode);
                outputIR = parser.parse(strippedCode);
            }

            // Reconstruct Java state variables if they were lost due to stripping or parsing issues
            if (!outputIR.stateVariables || outputIR.stateVariables.length === 0) {
                const constrBody = extractMethodBody(parseableCode, className || 'constructor');
                if (constrBody) {
                    outputIR.stateVariables = [];
                    // Java specific state variable regex: private|public|protected type name;
                    const stateVarRegex = /(?:private|public|protected|static|final|\s)+\s+([\w<>\d\[\]]+)\s+(\w+)\s*(?:=\s*[^;]+)?;/g;
                    let match;
                    while ((match = stateVarRegex.exec(code)) !== null) {
                        const typeStr = match[1];
                        const varName = match[2];
                        outputIR.stateVariables.push({
                            name: varName,
                            type: { kind: 'primitive', type: mapJavaToSolidityType(typeStr) },
                            visibility: 'public'
                        });
                    }
                }
            }

            fs.writeFileSync(path.join(process.cwd(), 'debug_ir_java.json'), JSON.stringify(outputIR, null, 2));
            enhanceIR(outputIR, parseableCode, className);

            const writer = new SolidityWriter();
            finalOutput = writer.generate(outputIR);
        } else {
            // Default to JavaScript
            const sanitizedCode = code.replace(/^\s*function\s+(\w+)\s*\(/gm, '$1(');
            const transformer = new Transformer();

            try {
                outputIR = transformer.transform(sanitizedCode);
            } catch (err) {
                // Fallback: If transformer fails on complex syntax (e.g., CallExpression)
                // strip method bodies and parse just the skeleton
                const strippedCode = stripMethodBodiesForParser(sanitizedCode);
                outputIR = transformer.transform(strippedCode);
            }

            const classMatch = code.match(/class\s+(\w+)/);
            const className = classMatch ? classMatch[1] : "";

            // Reconstruct state variables if they were lost due to stripping
            if (!outputIR.stateVariables || outputIR.stateVariables.length === 0) {
                const constrBody = extractMethodBody(sanitizedCode, 'constructor');
                if (constrBody) {
                    outputIR.stateVariables = [];
                    const stateVarRegex = /this\.(\w+)\s*=\s*([^;]+);/g;
                    const objectLiteralRegex = /this\.(\w+)\s*=\s*\{\s*([^}]+)\s*\}/g;
                    let match;

                    // Handle regular assignments
                    while ((match = stateVarRegex.exec(constrBody)) !== null) {
                        const varName = match[1];
                        const initVal = match[2].trim();
                        if (initVal.startsWith('{')) continue;

                        let inferredType = 'uint256';

                        if (initVal.includes('new Map()')) {
                            if (varName.toLowerCase().includes('role') || varName.toLowerCase().includes('permission')) {
                                inferredType = 'mapping(bytes32 => mapping(address => bool))';
                            } else {
                                inferredType = 'mapping(uint256 => uint256)';
                            }
                        }
                        else if (initVal === 'false' || initVal === 'true') inferredType = 'bool';
                        else if (initVal.includes('Address') || varName.toLowerCase().includes('address') || varName.toLowerCase() === 'admin') inferredType = 'address';
                        else if (initVal.startsWith('"') || initVal.startsWith("'") || initVal.startsWith('`')) {
                            if (initVal.length > 40 && (initVal.includes('0x') || initVal.includes('Role'))) inferredType = 'bytes32';
                            else inferredType = 'string';
                        }

                        outputIR.stateVariables.push({
                            name: varName,
                            type: { kind: 'primitive', type: inferredType },
                            visibility: 'public'
                        });
                    }

                    // Handle object literals (flatten them)
                    while ((match = objectLiteralRegex.exec(constrBody)) !== null) {
                        const objName = match[1];
                        const content = match[2];
                        const properties = content.split(',').map((p: any) => p.trim());
                        properties.forEach((prop: any) => {
                            const parts = prop.split(':').map((s: any) => s.trim());
                            if (parts.length >= 2) {
                                const key = parts[0];
                                const val = parts[1];
                                let infType = 'uint256';
                                if (val.startsWith('"') || val.startsWith("'")) {
                                    if (val.includes('0x')) infType = 'bytes32';
                                    else infType = 'string';
                                }
                                outputIR.stateVariables.push({
                                    name: `${objName}_${key}`,
                                    type: { kind: 'primitive', type: infType },
                                    visibility: 'public'
                                });
                            }
                        });
                    }
                }
            }

            // Enhance IR for JavaScript too (to fix return types and other issues)
            enhanceIR(outputIR, code, className);

            const writer = new SolidityWriter();
            finalOutput = writer.generate(outputIR);
        }

        // Common Solidity cleanup/fixes for all transpilation paths (Java/JS)
        if (finalOutput && language !== 'solidity') {
            finalOutput = cleanupSolidityOutput(finalOutput);
        }

        // Handle Rust target if requested
        if (targetLanguage === 'rust' && finalOutput) {
            fs.writeFileSync(path.join(process.cwd(), 'debug_intermediate_sol.sol'), finalOutput);
            const ast = compileSolidityToAST(finalOutput);
            const rustWriter = new RustWriter();
            finalOutput = rustWriter.generate(ast);
        }

        // Final cleanup for headers
        if (finalOutput.startsWith("// SPDX-License-Identifier") &&
            finalOutput.indexOf("// SPDX-License-Identifier", 10) !== -1) {
            // Remove redundant headers if transformer/writer added them
            const firstHeaderEnd = finalOutput.indexOf("\n", finalOutput.indexOf("pragma solidity") + 5);
            if (firstHeaderEnd !== -1) {
                const rest = finalOutput.substring(firstHeaderEnd).trim();
                if (rest.startsWith("// SPDX") || rest.startsWith("pragma")) {
                    // The writer likely added its own. We can probably just keep the writer's one if it's there.
                    // But for now, let's just make sure we don't have TWO.
                }
            }
        }

        return NextResponse.json({ output: finalOutput });

    } catch (error) {
        console.error('Transpilation error:', error);
        return NextResponse.json({
            error: 'Transpilation failed: ' + (error as Error).message,
            stack: (error as Error).stack
        }, { status: 500 });
    }
}


function enhanceIR(ir: any, sourceCode: string, className: string = "") {
    // 0. Enhance state variables types from comments
    if (ir.stateVariables) {
        for (const variable of ir.stateVariables) {
            const varRegex = new RegExp(`\\/\\*\\*\\s*@type\\s*\\{([^}]+)\\}\\s*\\*\\/\\s*(?:private|public|protected|static|final|\\s)+\\s+([\\w<>\\[\\]]+)\\s+${variable.name}\\s*;`, 'm');
            const match = sourceCode.match(varRegex);
            if (match) {
                variable.type = {
                    kind: "primitive",
                    type: match[1].trim()
                };
            } else {
                // Try to extract Java type and map it
                const javaTypeRegex = new RegExp(`(?:private|public|protected|static|final|\\s)+\\s+([\\w<>\\[\\]]+)\\s+${variable.name}\\s*;`, 'm');
                const javaMatch = sourceCode.match(javaTypeRegex);
                if (javaMatch) {
                    variable.type = {
                        kind: "primitive",
                        type: mapJavaToSolidityType(javaMatch[1])
                    };
                } else if (!variable.type || variable.type === 'unknown') {
                    variable.type = {
                        kind: "primitive",
                        type: "uint256"
                    };
                }
            }
        }
    }

    if (!ir.functions) return;

    for (const func of ir.functions) {
        // Detect constructor (which we temporarily renamed to contain 'void' but parser keeps original name usually)
        // If parser parsed "void Voting()", the function name is "Voting".
        let isConstructor = false;
        if (className && func.name === className) {
            func.name = 'constructor';
            isConstructor = true;
        }

        // Clean up JS specific modifiers from IR 
        if (func.returns && func.returns.type === 'async') {
            func.returns = { kind: "primitive", type: "uint256" };
        }

        // Check if the function body contains "unknown" or if we should force update constructors
        let shouldEnhance = isConstructor;

        if (!shouldEnhance) {
            if (!func.returns && func.statements && func.statements.length > 0) {
                // Even if body is parsed, if returns is missing we might need to re-extract or at least fix returns
                // However, we only need to re-extract if we want to extract from source.
                // Let's just say we should enhance if returns is missing and it's not a constructor.
                shouldEnhance = true;
            } else if (!func.statements || func.statements.length === 0) {
                // If the parser returned an empty body, we should try to extract it from source
                shouldEnhance = true;
            } else {
                // If any statement is "unknown", we replace the whole body
                for (const stmt of func.statements) {
                    if (stmt.type === 'Expression' &&
                        stmt.expression &&
                        stmt.expression.name === 'unknown') {
                        shouldEnhance = true;
                        break;
                    }
                }
            }
        }

        if (shouldEnhance) {
            let searchName = func.name;
            if (func.name === 'constructor' && className) {
                searchName = className;
            }

            const body = extractMethodBody(sourceCode, searchName);
            if (body) {
                // Consolidated Java/JS -> Solidity heuristic mapping
                let solidityBody = body
                    .replace(/this\./g, '') // Remove 'this.'
                    .replace(/System\.out\.println/g, '/* console.log */') // Map to comment
                    .replace(/["']msg\.sender["']/, 'msg.sender') // Fix mocking of msg.sender
                    .trim();

                // Advanced replacements for common idioms (shared with JS where applicable)
                solidityBody = solidityBody
                    .replace(/\bconst\b\s+/g, 'uint256 ')
                    .replace(/\blet\b\s+/g, 'uint256 ')
                    .replace(/\bvar\b\s+/g, 'uint256 ')
                    .replace(/\s*\|\|\s*0/g, '') // remove || 0 fallbacks
                    .replace(/throw\s+new\s+Error\(([^)]+)\)/g, 'require(false, $1)')
                    .replace(/console\.log\((?:[^()]+|\((?:[^()]+|\([^()]*\))*\))*\);?/g, ''); // remove console.log entirely

                // 1. RBAC / Nested Patterns - MUST RUN BEFORE STANDALONE .get()
                solidityBody = solidityBody
                    .replace(/\.get\(([^)]+)\)\s*\?\s*\.has\(([^)]+)\)/g, '[$1][$2]') // nested map check: .get(a)?.has(b)
                    .replace(/\.get\(([^)]+)\)\s*\.has\(([^)]+)\)/g, '[$1][$2]')  // nested map check: .get(a).has(b)
                    .replace(/\.get\(([^)]+)\)\s*\.add\(([^)]+)\)/g, '[$1][$2] = true') // nested set add: .get(a).add(b)
                    .replace(/if\s*\(!hasRole\[([^\]]+)\]\)\s*\{[\s\S]*?\}/g, ''); // Remove redundant initialization check/block across lines

                // 2. Handle Simple Object Literals (like this.roles = { ... })
                solidityBody = solidityBody.replace(/(\w+)\s*=\s*\{\s*([^}]+)\s*\}/g, (match: any, objName: any, content: any) => {
                    const properties = content.split(',').map((p: any) => p.trim());
                    return properties.map((prop: any) => {
                        const parts = prop.split(':').map((s: any) => s.trim());
                        if (parts.length < 2) return '';
                        return `${objName}_${parts[0]} = ${parts[1]}`;
                    }).filter((s: any) => s !== '').join(';\n        ');
                });

                // 3. Object-style property access (roles.ADMIN -> roles_ADMIN), exclude common methods
                solidityBody = solidityBody.replace(/(\w+)\.(?!(?:get|set|has|add|put|push|length|pop|log|hasRole)\b)(\w+)/g, '$1_$2');

                // 4. Standalone Map/Dictionary/Set/List Replacements
                solidityBody = solidityBody
                    .replace(/ArrayList<[\w<>]+>/g, '[]') // Basic Java Collection mapping
                    .replace(/\.add\(([^)]+)\)/g, '.push($1)') // List add -> push
                    .replace(/\.size\(\)/g, '.length') // List size -> length
                    .replace(/\.get\(([^)]+)\)/g, '[$1]') // List/Map get -> [index/key]
                    .replace(/\.put\(([^,]+),\s*([^)]+)\)/g, '[$1] = $2') // Map put -> [key] = val
                    .replace(/\.set\(([^,]+),\s*([^)]+)\)/g, '[$1] = $2') // map.set(key, val) -> map[key] = val
                    .replace(/\.has\(([^)]+)\)/g, '[$1]') // map.has(key) -> map[key]
                    .replace(/\.add\(([^)]+)\)/g, '[$1] = true') // set.add(val) -> [val] = true
                    .replace(/HashMap<[\w<>, ]+>/g, 'mapping') // Basic Map mapping
                    .replace(/new\s+(?:HashMap|ArrayList|Set|Map|Map<.*>|Set<.*>|<.*>)\(.*\)/g, '') // remove initializers
                    .replace(/=\s*;/g, ';') // clean up empty assignments
                    .replace(/\?\./g, '.') // remaining optional chaining to regular dot
                    .replace(/console\_log/g, '') // cleanup
                    .replace(/\[\s*\]/g, '[]'); // ensure correct empty array syntax

                // 5. Heuristic Parameter Type Mapping (RBAC)
                // If a function is a method of the class, check its parameters
                const signature = ir.functions.find((f: any) => f.name === searchName);
                if (signature) {
                    signature.parameters.forEach((p: any) => {
                        const lowName = p.name.toLowerCase();
                        if (lowName.includes('role')) p.type.type = 'bytes32';
                        else if (lowName.includes('account') || lowName.includes('admin') || lowName.includes('payee') || lowName.includes('sender')) p.type.type = 'address';
                    });
                }

                // Account/Address Type mismatches and Equality Operators
                solidityBody = solidityBody
                    .replace(/===/g, '==')
                    .replace(/!==/g, '!=')
                    .replace(/(\w+)\s*==\s*null/g, '$1 == address(0)') // null check for addresses
                    .replace(/Boolean\.TRUE/g, 'true')
                    .replace(/Boolean\.FALSE/g, 'false');

                // String interpolation replacements
                solidityBody = solidityBody
                    .replace(/`([^`]+)`/g, (match: any, p1: any) => {
                        // basic conversion of JS template literals to ABI encode packed (approx)
                        // Wrap the whole thing, replace ${x} with ", x, "
                        return 'string(abi.encodePacked("' + p1.replace(/\$\{([^}]+)\}/g, '", $1, "') + '"))';
                    });
                if (!func.returns && sourceCode.includes('class')) {
                    // 1. Try to find @type annotation in comment above method
                    const commentRegex = new RegExp(`\\/\\*\\*\\s*@type\\s*\\{([^}]+)\\}\\s*\\*\\/\\s*(?:public|private|protected|static|final|\\s)+\\s+[\\w<>\\[\\]]+\\s+${searchName}\\s*\\(`, 'm');
                    const commentMatch = sourceCode.match(commentRegex);
                    if (commentMatch) {
                        func.returns = {
                            kind: "primitive",
                            type: commentMatch[1].trim()
                        };
                    } else {
                        // 2. Robust Java return type extraction from signature
                        const sigRegex = new RegExp(`(?:public|private|protected|static|final|\\s)+\\s+([\\w<>\\[\\]]+)\\s+${searchName}\\s*\\(`, 'm');
                        const sigMatch = sourceCode.match(sigRegex);
                        if (sigMatch) {
                            const javaType = sigMatch[1];
                            if (javaType !== 'void' && !['public', 'private', 'protected', 'static', 'final'].includes(javaType)) {
                                func.returns = {
                                    kind: "primitive",
                                    type: mapJavaToSolidityType(javaType)
                                };
                            }
                        }
                    }
                }

                // Fallback: If body has "return" but func.returns is null, default to uint256
                if (!func.returns && (solidityBody.includes('return ') || solidityBody.startsWith('return '))) {
                    func.returns = {
                        kind: "primitive",
                        type: "uint256"
                    };
                }

                // To avoid the "ExpressionStatement adds a semicolon" issue:
                // If it's a block, we can't easily tell the IR.
                // Hack: if it's a block, the SolidityWriter in polysol-js-core will output it as is but append ;
                // which results in }; which is sometimes okay but not after a block.

                // Let's try to strip trailing semicolon if we know it's a block
                if (solidityBody.endsWith('}')) {
                    // One trick is to wrap the body in a way that doesn't mind the trailing semicolon, 
                    // or just accept the }; for now and clean it up in finalOutput.
                }

                if (solidityBody.endsWith(';')) {
                    solidityBody = solidityBody.substring(0, solidityBody.length - 1).trim();
                }

                func.statements = [{
                    type: "Expression",
                    expression: {
                        type: "Identifier",
                        name: solidityBody
                    }
                }];
            }
        }
    }
}

// Global cleanup for corrupted output from SolidityWriter
function cleanupSolidityOutput(code: string): string {
    let cleaned = code
        .replace(/function\s+constructor/g, 'constructor')
        .replace(/constructor\s*\(\s*\)\s*public/g, 'constructor()') // Fix Solidity 0.8 constructor syntax
        .replace(/constructor\s*\(([^)]+)\)\s*public/g, 'constructor($1)') // Fix Solidity 0.8 constructor with params
        .replace(/returns\s*\(\s*async\s*\)/g, '') // Remove async keyword placed blindly by polysol-js-core
        .replace(/\};\s*;/g, '}') // Remove double semicolons after blocks
        .replace(/\}\s*;/g, '}') // Remove semicolon after blocks
        .replace(/\);\s*;/g, ');') // Fix potential double semicolons from expression wrap
        .replace(/public\s+view\s+\{/g, 'public {') // Strip view modifier from mutative functions
        .replace(/\n\s*return\s+(true|false);\s*\n/g, '\n') // Remove boolean returns that cause Solidity errors if returns() isn't declared
        .replace(/\(([^)]+)\)/g, (match: any, p1: any) => {
            // Add 'memory' to complex types in parameter lists if missing, but NOT in mappings
            if (p1.includes('=>')) return '(' + p1 + ')'; // Skip mappings
            return '(' + p1.replace(/\b(string|bytes|\w+\[\])(?!\s+memory|\s+calldata|\s+storage)\b/g, '$1 memory') + ')';
        })
        .replace(/returns\s*\(([^)]+)\)/g, (match: any, p1: any) => {
            // Add 'memory' to complex types in return types if missing
            return 'returns (' + p1.replace(/\b(string|bytes|\w+\[\])(?!\s+memory|\s+calldata|\s+storage)\b/g, '$1 memory') + ')';
        });

    // Remove redundant headers
    const headers = cleaned.match(/\/\/ SPDX-License-Identifier:.*\npragma solidity \^0\.8\.\d+;/g);
    if (headers && headers.length > 1) {
        cleaned = cleaned.replace(/\/\/ SPDX-License-Identifier:.*\npragma solidity \^0\.8\.\d+;/g, '');
        cleaned = headers[0] + "\n\n" + cleaned;
    }

    return cleaned;
}

function mapJavaToSolidityType(javaType: string): string {
    const isArray = javaType.includes('[]');
    let type = javaType.replace(/\[\]/, '').trim();

    // Handle Generics (HashMap, ArrayList, etc.)
    const genericMatch = type.match(/(\w+)<(.+)>/);
    if (genericMatch) {
        const container = genericMatch[1].toLowerCase();
        const innerTypes = genericMatch[2].split(',').map((t: any) => t.trim());

        if (container === 'hashmap' || container === 'map') {
            const keyType = mapJavaToSolidityType(innerTypes[0]);
            const valType = mapJavaToSolidityType(innerTypes[1] || 'Object');
            return `mapping(${keyType} => ${valType})`;
        }
        if (container === 'arraylist' || container === 'list') {
            const innerType = mapJavaToSolidityType(innerTypes[0]);
            return `${innerType}[]`;
        }
    }

    type = type.toLowerCase();
    let baseType = 'uint256';
    switch (type) {
        case 'int':
        case 'integer':
            baseType = 'uint256'; // Default Java 'int' to 'uint256' for Solidity logic usually
            break;
        case 'uint':
        case 'uint256':
            baseType = 'uint256';
            break;
        case 'long':
            baseType = 'uint256';
            break;
        case 'short':
        case 'byte':
            baseType = 'uint8';
            break;
        case 'boolean':
        case 'bool':
            baseType = 'bool';
            break;
        case 'string':
            baseType = 'string';
            break;
        case 'address':
            baseType = 'address';
            break;
        default:
            baseType = javaType; // Keep custom objects as potential contract names or types
    }

    return isArray ? `${baseType}[]` : baseType;
}

function extractMethodBody(source: string, methodName: string): string | null {
    // Regex to find the method definition:
    // keywords (public/private/protected/static/final/abstract/synchronized) * Type methodName ( params ) {
    // We ignore the keywords and return type for matching simplification, keying off methodName.
    // caveat: constructors might be tricky if they share name with class, but usually IR has 'constructor' or specific name.
    // The parser output for constructor has name 'constructor' ? or ClassName?
    // In JavaParserAdapter output seen earlier: "name": "increment"

    // Simplistic regex to find start of method
    // JS/Urban: methodName(...) {
    // Java: type methodName(...) {
    const methodStartRegex = new RegExp(`(?:[\\w<>\\[\\]]+\\s+)?${methodName}\\s*\\([^)]*\\)\\s*\\{`, 'm');
    const match = source.match(methodStartRegex);

    if (!match) return null;

    const startIndex = match.index! + match[0].length;
    let braceCount = 1;
    let endIndex = startIndex;

    while (braceCount > 0 && endIndex < source.length) {
        const char = source[endIndex];
        if (char === '{') braceCount++;
        else if (char === '}') braceCount--;
        endIndex++;
    }

    if (braceCount === 0) {
        // Return content inside the braces
        return source.substring(startIndex, endIndex - 1);
    }

    return null;
}

function compileSolidityToAST(code: string): any {
    const input = {
        language: 'Solidity',
        sources: {
            'Source.sol': {
                content: code.includes('pragma solidity') ? code : `// SPDX-License-Identifier: MIT\npragma solidity ^0.8.0;\n\n${code}`
            }
        },
        settings: {
            outputSelection: {
                '*': {
                    '': ['ast']
                }
            }
        }
    };

    const solcOutputRaw = solc.compile(JSON.stringify(input));
    const output = JSON.parse(solcOutputRaw);
    if (output.errors) {
        const errors = output.errors.filter((e: any) => e.severity === 'error');
        if (errors.length > 0) {
            throw new Error(errors[0].formattedMessage);
        }
    }
    return output.sources['Source.sol'].ast;
}

function stripMethodBodiesForParser(source: string): string {
    let result = "";
    let braceDepth = 0;
    let inString = false;
    let stringChar = '';
    let isClass = source.includes('class ');
    // If it's a class, methods are at depth 1 (the class { is 1, method { is 2)
    const targetDepth = isClass ? 2 : 1;

    for (let i = 0; i < source.length; i++) {
        const char = source[i];

        if ((char === '"' || char === "'" || char === "\`") && source[i - 1] !== '\\\\') {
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
