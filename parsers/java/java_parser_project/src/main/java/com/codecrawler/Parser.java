package com.codecrawler;

import com.github.javaparser.JavaParser;
import com.github.javaparser.ParseResult;
import com.github.javaparser.ast.CompilationUnit;
import com.github.javaparser.ast.body.*;
import com.github.javaparser.ast.expr.MethodCallExpr;
import com.github.javaparser.ast.type.ClassOrInterfaceType;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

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

            entities.add(new Entity(name, entityType, filePath, code));

            // Inheritance (extends)
            for (ClassOrInterfaceType extended : decl.getExtendedTypes()) {
                relationships.add(new Relationship(name, extended.getNameAsString(), "inherits"));
            }

            // Interface implementation (implements)
            for (ClassOrInterfaceType implemented : decl.getImplementedTypes()) {
                relationships.add(new Relationship(name, implemented.getNameAsString(), "implements"));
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

            // Method calls inside this method body
            method.findAll(MethodCallExpr.class).forEach(call -> {
                String callee = call.getScope()
                        .map(s -> s.toString() + "." + call.getNameAsString())
                        .orElse(call.getNameAsString());
                relationships.add(new Relationship(qualifiedName, callee, "calls"));
            });
        });
    }
}
