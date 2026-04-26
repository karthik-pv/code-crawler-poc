import json
import os
import shutil
import subprocess
import sys
from pathlib import Path
from typing import List

from parsers.base_parser import BaseParser, ParseResult, ParsedEntity, ParsedRelationship

# Absolute path to the Maven project root
_JAVA_PROJECT_DIR = Path(__file__).parent / "java_parser_project"
_JAR_PATH = _JAVA_PROJECT_DIR / "target" / "java-parser.jar"


def _jar_is_stale() -> bool:
    if not _JAR_PATH.exists():
        return True

    jar_mtime = _JAR_PATH.stat().st_mtime
    pom_path = _JAVA_PROJECT_DIR / "pom.xml"
    if pom_path.exists() and pom_path.stat().st_mtime > jar_mtime:
        return True

    src_root = _JAVA_PROJECT_DIR / "src" / "main" / "java"
    if not src_root.exists():
        return False

    for source_file in src_root.rglob("*.java"):
        if source_file.stat().st_mtime > jar_mtime:
            return True

    return False


def _maven_executable() -> str:
    """
    Pick the correct Maven launcher for the current platform.
    On Windows, use mvn.cmd because subprocess() may not resolve batch launchers
    from a bare `mvn` token consistently.
    """
    candidates = ["mvn.cmd", "mvn"] if os.name == "nt" else ["mvn"]
    for candidate in candidates:
        resolved = shutil.which(candidate)
        if resolved:
            return resolved
    raise RuntimeError(
        "Maven executable not found in PATH. Install Maven and ensure its bin directory is in PATH "
        f"(tried: {', '.join(candidates)})."
    )


def _build_jar() -> None:
    """Run `mvn clean package` to produce the fat jar."""
    print("[JavaParserRunner] Building Java parser JAR...", file=sys.stderr)
    try:
        maven_cmd = _maven_executable()
        result = subprocess.run(
            [maven_cmd, "clean", "package", "-q"],
            cwd=str(_JAVA_PROJECT_DIR),
            capture_output=True,
            text=True,
        )
    except FileNotFoundError as exc:
        raise RuntimeError("Maven executable path resolved but could not be started.") from exc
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
        if _JAR_PATH.exists() and not _jar_is_stale():
            return

        if self.auto_build:
            _build_jar()
            return

        reason = "stale or missing"
        raise FileNotFoundError(
            f"Java parser JAR is {reason} at {_JAR_PATH}. "
            "Run `mvn clean package` inside parsers/java/java_parser_project/."
        )

    def parse_directory(self, path: str) -> ParseResult:
        self._ensure_jar()

        # Invoke the Java parser
        try:
            proc = subprocess.run(
                ["java", "-jar", str(_JAR_PATH), path],
                capture_output=True,
                text=True,
                encoding="utf-8",
            )
        except FileNotFoundError as exc:
            raise RuntimeError(
                "Java runtime executable not found. Ensure Java is installed and available in PATH."
            ) from exc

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
