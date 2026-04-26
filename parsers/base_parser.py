from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import List


@dataclass
class ParsedEntity:
    name: str
    type: str          # function | class | interface
    file_path: str
    code_text: str
    language: str


@dataclass
class ParsedRelationship:
    source_name: str
    target_name: str
    relationship_type: str   # calls | inherits | implements


@dataclass
class ParseResult:
    entities: List[ParsedEntity] = field(default_factory=list)
    relationships: List[ParsedRelationship] = field(default_factory=list)


class BaseParser(ABC):
    @abstractmethod
    def parse_directory(self, path: str) -> ParseResult:
        """Parse all source files in the given directory recursively."""
        ...
