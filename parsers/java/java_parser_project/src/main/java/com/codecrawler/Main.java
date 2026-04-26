package com.codecrawler;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

public class Main {

    public static void main(String[] args) {
        if (args.length < 1) {
            System.err.println("Usage: java -jar java-parser.jar <directory>");
            System.exit(1);
        }

        String directoryPath = args[0];
        File directory = new File(directoryPath);

        if (!directory.exists() || !directory.isDirectory()) {
            System.err.println("Error: '" + directoryPath + "' is not a valid directory.");
            System.exit(1);
        }

        List<Entity> entities = new ArrayList<>();
        List<Relationship> relationships = new ArrayList<>();

        Parser parser = new Parser();
        try {
            parser.parseDirectory(directory, entities, relationships);
        } catch (IOException e) {
            System.err.println("Fatal parse error: " + e.getMessage());
            System.exit(1);
        }

        String json = JsonExporter.toJson(entities, relationships);
        System.out.println(json);
    }
}
