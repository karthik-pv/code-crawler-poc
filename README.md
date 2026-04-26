# Code Crawler

An interactive codebase visualizer. Parse Python or Java projects, extract entities (functions, classes, interfaces) and their relationships (calls, inherits, implements), store them in PostgreSQL, and explore the result as an interactive graph.

---

## Prerequisites

| Tool | Version |
|------|---------|
| Python | 3.11+ |
| PostgreSQL | 14+ |
| Java JDK | 11+ |
| Maven | 3.8+ |

---

## Project Structure

```
root/
├── app.py                        ← FastAPI entrypoint
├── requirements.txt
├── .env.example
├── database/
│   ├── db.py                     ← SQLAlchemy engine + session
│   └── models.py                 ← Entity, Relationship ORM models
├── parsers/
│   ├── base_parser.py            ← Abstract BaseParser + data classes
│   ├── parser_factory.py         ← Factory: get_parser(language)
│   ├── python/
│   │   └── python_parser.py      ← Python AST parser
│   └── java/
│       ├── runner.py             ← Python wrapper for Java subprocess
│       └── java_parser_project/
│           ├── pom.xml
│           └── src/main/java/com/codecrawler/
│               ├── Main.java
│               ├── Parser.java
│               ├── Entity.java
│               ├── Relationship.java
│               └── JsonExporter.java
├── services/
│   ├── parser_service.py         ← Orchestrate parse → DB store
│   └── graph_service.py          ← Build graph payload for frontend
├── api/
│   └── routes.py                 ← FastAPI routes
└── frontend/
    ├── index.html
    ├── app.js
    └── styles.css
```

---

## Setup

### 1. Clone & enter directory

```bash
cd "Code Crawler"
```

### 2. Create Python virtual environment

```bash
python -m venv venv
# Windows
venv\Scripts\activate
# Linux/Mac
source venv/bin/activate
```

### 3. Install Python dependencies

```bash
pip install -r requirements.txt
```

### 4. Configure environment

```bash
cp .env.example .env
# Edit .env and set your PostgreSQL connection string:
# DATABASE_URL=postgresql://user:password@localhost:5432/code_crawler
```

### 5. Create the PostgreSQL database

```sql
CREATE DATABASE code_crawler;
```

### 6. Build the Java parser (required only for Java parsing)

```bash
cd parsers/java/java_parser_project
mvn clean package
cd ../../..
```

This produces `parsers/java/java_parser_project/target/java-parser.jar`.

> **Note:** If you skip this step, the Java JAR will be built automatically the first time you parse a Java project (requires Maven to be on PATH).

---

## Running

```bash
python app.py
```

The server starts at `http://localhost:8000`.

Open your browser at **`http://localhost:8000`** to access the UI.

The interactive API docs are available at `http://localhost:8000/docs`.

---

## API Reference

### `POST /parse`

Parse a source directory and store results.

```json
{
  "path": "/absolute/path/to/project",
  "language": "python"
}
```

Response:
```json
{
  "status": "ok",
  "summary": {
    "entities_stored": 42,
    "relationships_stored": 18,
    "language": "python",
    "path": "/absolute/path/to/project"
  }
}
```

### `GET /graph`

Returns full graph for visualization.

```json
{
  "nodes": [{ "id": "1", "label": "MyClass", "type": "class", "file": "...", "language": "python" }],
  "edges": [{ "id": "1", "source": "1", "target": "2", "type": "calls" }]
}
```

### `GET /entity/{id}`

Returns full detail for a single entity including `code_text`.

---

## Using the UI

1. **Enter the absolute path** to your project directory in the left panel.
2. **Select the language** (Python or Java).
3. Click **▶ Parse** — entities and relationships are extracted and stored.
4. The **graph renders automatically** after parsing.

### Graph Navigation

| Interaction | Effect |
|-------------|--------|
| Click a node | Show entity detail + highlight traversal |
| Mode: Forward | Highlights outgoing (callee/child) edges |
| Mode: Backward | Highlights incoming (caller/parent) edges |
| Mode: Custom + Ctrl+Click | Multi-select nodes for export |
| Scroll wheel | Zoom |
| Click & drag | Pan |
| ⊡ Fit | Fit all nodes in view |

### Exporting Code

1. Switch to **Custom** mode and **Ctrl+click** nodes, OR click a node then **+ Add to Export**.
2. Click **Export** — all selected code blocks are copied to clipboard in Markdown format:

```
## MyFunction (function)
```python
def my_function():
    ...
```

---

## Node Shapes

| Shape | Entity Type |
|-------|-------------|
| Oval | Function |
| Rectangle | Class |
| Diamond | Interface |

---

## Edge Colors

| Color | Relationship |
|-------|-------------|
| Purple | calls |
| Green (dashed) | inherits |
| Yellow (dotted) | implements |

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/code_crawler` | PostgreSQL connection string |
| `HOST` | `0.0.0.0` | Server bind host |
| `PORT` | `8000` | Server bind port |
