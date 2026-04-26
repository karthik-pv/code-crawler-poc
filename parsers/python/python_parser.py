import ast
import os
import textwrap
from typing import Dict, List, Optional

from parsers.base_parser import BaseParser, ParseResult, ParsedEntity, ParsedRelationship


class _EntityCollector(ast.NodeVisitor):
    """Single-pass AST visitor that collects entities and call relationships."""

    def __init__(self, source_lines: List[str], file_path: str):
        self.source_lines = source_lines
        self.file_path = file_path
        self.entities: List[ParsedEntity] = []
        self.relationships: List[ParsedRelationship] = []

        # Stack tracks the currently active class/function scope names
        self._scope_stack: List[str] = []

    # ------------------------------------------------------------------ helpers

    def _extract_code(self, node: ast.AST) -> str:
        """Return the raw source text for an AST node."""
        start = node.lineno - 1
        end = node.end_lineno  # type: ignore[attr-defined]
        block = self.source_lines[start:end]
        return textwrap.dedent("".join(block))

    def _current_scope(self) -> Optional[str]:
        return self._scope_stack[-1] if self._scope_stack else None

    # ----------------------------------------------------------------- visitors

    def visit_ClassDef(self, node: ast.ClassDef):
        code = self._extract_code(node)
        entity = ParsedEntity(
            name=node.name,
            type="class",
            file_path=self.file_path,
            code_text=code,
            language="python",
        )
        self.entities.append(entity)

        # Inheritance
        for base in node.bases:
            base_name = self._resolve_name(base)
            if base_name:
                self.relationships.append(
                    ParsedRelationship(
                        source_name=node.name,
                        target_name=base_name,
                        relationship_type="inherits",
                    )
                )

        self._scope_stack.append(node.name)
        self.generic_visit(node)
        self._scope_stack.pop()

    def visit_FunctionDef(self, node: ast.FunctionDef):
        self._handle_function(node)

    def visit_AsyncFunctionDef(self, node: ast.AsyncFunctionDef):
        self._handle_function(node)

    def _handle_function(self, node):
        code = self._extract_code(node)
        entity = ParsedEntity(
            name=node.name,
            type="function",
            file_path=self.file_path,
            code_text=code,
            language="python",
        )
        self.entities.append(entity)

        parent = self._current_scope()
        self._scope_stack.append(node.name)

        # Collect all Call nodes inside this function body
        for child in ast.walk(node):
            if isinstance(child, ast.Call):
                callee = self._resolve_name(child.func)
                if callee:
                    source = node.name
                    self.relationships.append(
                        ParsedRelationship(
                            source_name=source,
                            target_name=callee,
                            relationship_type="calls",
                        )
                    )

        self._scope_stack.pop()

    @staticmethod
    def _resolve_name(node: ast.AST) -> Optional[str]:
        """Best-effort extraction of a callable / base-class name."""
        if isinstance(node, ast.Name):
            return node.id
        if isinstance(node, ast.Attribute):
            return node.attr
        return None


class PythonParser(BaseParser):
    def parse_directory(self, path: str) -> ParseResult:
        result = ParseResult()

        for root, _dirs, files in os.walk(path):
            for filename in files:
                if not filename.endswith(".py"):
                    continue
                file_path = os.path.join(root, filename)
                self._parse_file(file_path, result)

        return result

    def _parse_file(self, file_path: str, result: ParseResult) -> None:
        try:
            with open(file_path, "r", encoding="utf-8", errors="replace") as fh:
                source = fh.read()
        except OSError:
            return

        try:
            tree = ast.parse(source, filename=file_path)
        except SyntaxError:
            return

        source_lines = [line + "\n" for line in source.splitlines()]
        collector = _EntityCollector(source_lines, file_path)
        collector.visit(tree)

        result.entities.extend(collector.entities)
        result.relationships.extend(collector.relationships)
