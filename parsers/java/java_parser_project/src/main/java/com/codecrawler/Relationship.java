package com.codecrawler;

public class Relationship {
    public String source;
    public String target;
    public String type;   // calls | inherits | implements

    public Relationship(String source, String target, String type) {
        this.source = source;
        this.target = target;
        this.type = type;
    }
}
