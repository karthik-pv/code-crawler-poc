package com.codecrawler;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;

import java.util.List;
import java.util.Map;
import java.util.LinkedHashMap;

public class JsonExporter {

    private static final Gson GSON = new GsonBuilder()
            .setPrettyPrinting()
            .disableHtmlEscaping()
            .create();

    public static String toJson(List<Entity> entities, List<Relationship> relationships) {
        Map<String, Object> root = new LinkedHashMap<>();
        root.put("entities", entities);
        root.put("relationships", relationships);
        return GSON.toJson(root);
    }
}
