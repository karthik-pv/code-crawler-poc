package com.codecrawler;

public class Entity {
    public String name;
    public String type;       // class | interface | function
    public String file_path;
    public String code_text;

    public Entity(String name, String type, String filePath, String codeText) {
        this.name = name;
        this.type = type;
        this.file_path = filePath;
        this.code_text = codeText;
    }
}
