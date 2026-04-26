import json
import os
import subprocess
import sys
from pathlib import Path
from typing import List

from parsers.base_parser import BaseParser, ParseResult, ParsedEntity, ParsedRelationship

# Absolute path to the Maven project root
_JAVA_PROJECT_DIR = Path(__file__).parent / "java_parser_project"
_JAR_PATH = _JAVA_PROJECT_DIR / "target" / "java-parser.jar"


def _build_jar() -> None:
    """Run `mvn clean package` to produce the fat jar."""
    print("[JavaParserRunner] Building Java parser JAR...", file=sys.stderr)
    result = subprocess.run(
        ["mvn", "clean", "package", "-q"],
        cwd=str(_JAVA_PROJECT_DIR),
        capture_output=True,
        text=True,
    )
    if result.returncode != 0:
        raise RuntimeError(
            f"Maven build failed (exit {result.returncode}):\n"
            f"STDOUT:\n{result.stdout}\n"
            f"STDERR:\n{result.stderr}"
        )
    print("[JavaParserRunner] Build successful.", file=sys.stderr)


class JavaParserRunner(BaseParser):
    def __init__(self, auto_build: bool = True):
        """
        auto_build: if True and the JAR is missing, Maven is invoked automatically.
        Set to False if you pre-built the JAR yourself.
        """
        self.auto_build = auto_build

    def _ensure_jar(self) -> None:
        if not _JAR_PATH.exists():
            if self.auto_build:
                _build_jar()
            else:
                raise FileNotFoundError(
                    f"Java parser JAR not found at {_JAR_PATH}. "
                    "Run `mvn clean package` inside parsers/java/java_parser_project/."
                )

    def parse_directory(self, path: str) -> ParseResult:
        self._ensure_jar()

        # Invoke the Java parser
        proc = subprocess.run(
            ["java", "-jar", str(_JAR_PATH), path],
            capture_output=True,
            text=True,
            encoding="utf-8",
        )

        if proc.returncode != 0:
            raise RuntimeError(
                f"Java parser exited with code {proc.returncode}:\n{proc.stderr}"
            )

        raw_output = proc.stdout.strip()
        if not raw_output:
            raise ValueError("Java parser produced no output.")

        try:
            data = json.loads(raw_output)
        except json.JSONDecodeError as exc:
            raise ValueError(f"Java parser returned invalid JSON: {exc}\nRaw output:\n{raw_output}")

        return self._convert(data)

    @staticmethod
    def _convert(data: dict) -> ParseResult:
        result = ParseResult()

        for e in data.get("entities", []):
            result.entities.append(
                ParsedEntity(
                    name=e["name"],
                    type=e["type"],
                    file_path=e["file_path"],
                    code_text=e["code_text"],
                    language="java",
                )
            )

        for r in data.get("relationships", []):
            result.relationships.append(
                ParsedRelationship(
                    source_name=r["source"],
                    target_name=r["target"],
                    relationship_type=r["type"],
                )
            )

        return result
