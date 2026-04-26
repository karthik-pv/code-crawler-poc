package com.codecrawler;

import com.github.javaparser.JavaParser;
import com.github.javaparser.ParseResult;
import com.github.javaparser.ast.CompilationUnit;
import com.github.javaparser.ast.body.*;
import com.github.javaparser.ast.expr.Expression;
import com.github.javaparser.ast.expr.MethodCallExpr;
import com.github.javaparser.ast.expr.NameExpr;
import com.github.javaparser.ast.expr.ThisExpr;
import com.github.javaparser.ast.type.ClassOrInterfaceType;
import com.github.javaparser.ast.type.Type;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

public class Parser {

    private final JavaParser javaParser = new JavaParser();

    public void parseDirectory(File directory, List<Entity> entities, List<Relationship> relationships) throws IOException {
        Files.walk(Paths.get(directory.toURI()))
                .filter(p -> p.toString().endsWith(".java"))
                .forEach(path -> {
                    try {
                        parseFile(path, entities, relationships);
                    } catch (IOException e) {
                        System.err.println("Failed to parse: " + path + " – " + e.getMessage());
                    }
                });
    }

    private void parseFile(Path path, List<Entity> entities, List<Relationship> relationships) throws IOException {
        String filePath = path.toAbsolutePath().toString();
        ParseResult<CompilationUnit> result = javaParser.parse(path);

        if (!result.isSuccessful() || !result.getResult().isPresent()) {
            System.err.println("Parse errors in " + filePath);
            return;
        }

        CompilationUnit cu = result.getResult().get();

        // ---- Classes and Interfaces ----------------------------------------
        cu.findAll(ClassOrInterfaceDeclaration.class).forEach(decl -> {
            String entityType = decl.isInterface() ? "interface" : "class";
            String code = decl.toString();
            String name = decl.getNameAsString();
            Set<String> emittedClassUses = new HashSet<>();

            entities.add(new Entity(name, entityType, filePath, code));

            // Inheritance (extends)
            for (ClassOrInterfaceType extended : decl.getExtendedTypes()) {
                relationships.add(new Relationship(name, extended.getNameAsString(), "inherits"));
            }

            // Interface implementation (implements)
            for (ClassOrInterfaceType implemented : decl.getImplementedTypes()) {
                relationships.add(new Relationship(name, implemented.getNameAsString(), "implements"));
            }

            // Field type dependencies (Controller -> Service, Service -> Repository, etc.)
            for (FieldDeclaration field : decl.getFields()) {
                for (VariableDeclarator variable : field.getVariables()) {
                    String targetType = simplifyTypeName(variable.getType());
                    if (targetType.isEmpty() || targetType.equals(name)) {
                        continue;
                    }
                    String relKey = name + "->" + targetType;
                    if (emittedClassUses.add(relKey)) {
                        relationships.add(new Relationship(name, targetType, "uses"));
                    }
                }
            }
        });

        // ---- Methods -------------------------------------------------------
        cu.findAll(MethodDeclaration.class).forEach(method -> {
            String methodName = method.getNameAsString();
            String code = method.toString();

            // Determine owning class/interface name for qualified method name
            String ownerName = method.findAncestor(ClassOrInterfaceDeclaration.class)
                    .map(TypeDeclaration::getNameAsString)
                    .orElse("__toplevel__");

            String qualifiedName = ownerName + "." + methodName;
            entities.add(new Entity(qualifiedName, "function", filePath, code));

            // Build local scope map so we can resolve calls like bookingService.getBooking(...)
            Map<String, String> scopedTypes = new HashMap<>();

            method.findAncestor(ClassOrInterfaceDeclaration.class).ifPresent(ownerDecl -> {
                for (FieldDeclaration field : ownerDecl.getFields()) {
                    for (VariableDeclarator variable : field.getVariables()) {
                        scopedTypes.put(variable.getNameAsString(), simplifyTypeName(variable.getType()));
                    }
                }
            });

            for (Parameter parameter : method.getParameters()) {
                scopedTypes.put(parameter.getNameAsString(), simplifyTypeName(parameter.getType()));
            }

            // Method calls inside this method body
            method.findAll(MethodCallExpr.class).forEach(call -> {
                String callee = resolveCallTarget(ownerName, call, scopedTypes);
                relationships.add(new Relationship(qualifiedName, callee, "calls"));
            });
        });
    }

    private String resolveCallTarget(String ownerName, MethodCallExpr call, Map<String, String> scopedTypes) {
        String methodName = call.getNameAsString();
        Optional<Expression> scopeOptional = call.getScope();

        if (scopeOptional.isEmpty()) {
            // Unqualified call inside same class method
            return ownerName + "." + methodName;
        }

        Expression scope = scopeOptional.get();
        if (scope instanceof ThisExpr) {
            return ownerName + "." + methodName;
        }

        if (scope instanceof NameExpr) {
            String variableName = ((NameExpr) scope).getNameAsString();
            String resolvedType = scopedTypes.get(variableName);
            if (resolvedType != null && !resolvedType.isEmpty()) {
                return resolvedType + "." + methodName;
            }
        }

        // Fallback to textual representation if type is unknown.
        return scope.toString() + "." + methodName;
    }

    private String simplifyTypeName(Type type) {
        String raw = type.asString().trim();
        if (raw.isEmpty()) {
            return raw;
        }

        // Remove generic suffix, e.g. List<Booking> -> List
        int genericIndex = raw.indexOf('<');
        if (genericIndex >= 0) {
            raw = raw.substring(0, genericIndex);
        }

        // Reduce fully qualified names, e.g. java.util.Map -> Map
        int dotIndex = raw.lastIndexOf('.');
        if (dotIndex >= 0 && dotIndex + 1 < raw.length()) {
            raw = raw.substring(dotIndex + 1);
        }

        return raw;
    }
}
