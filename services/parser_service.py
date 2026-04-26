from pathlib import Path

from sqlalchemy.orm import Session

from database.models import Entity, Relationship
from parsers.parser_factory import ParserFactory
from parsers.base_parser import ParseResult, ParsedEntity, ParsedRelationship


class ParserService:
    def __init__(self, db: Session):
        self.db = db

    @staticmethod
    def _normalize_dir_values(values: list[str]) -> set[str]:
        normalized: set[str] = set()
        for value in values:
            if not value:
                continue
            clean = value.strip().replace("\\", "/").strip("/")
            if clean:
                normalized.add(clean)
        return normalized

    @staticmethod
    def _is_entity_included(
        root_path: str,
        file_path: str,
        include_dirs: set[str],
        exclude_entries: set[str],
    ) -> bool:
        try:
            rel = Path(file_path).resolve().relative_to(Path(root_path).resolve())
            rel_parts = [part for part in rel.parts if part not in (".", "")]
        except Exception:
            rel_parts = Path(file_path).parts

        rel_dirs = [part.replace("\\", "/") for part in rel_parts[:-1]]
        rel_dir_path = "/".join(rel_dirs)

        if exclude_entries and ParserService._matches_exclude(rel_dirs, rel_dir_path, exclude_entries):
            return False

        if not include_dirs:
            return True

        if not rel_dir_path:
            return False

        for include_dir in include_dirs:
            if rel_dir_path == include_dir or rel_dir_path.startswith(f"{include_dir}/"):
                return True
        return False

    @staticmethod
    def _matches_exclude(rel_dirs: list[str], rel_dir_path: str, exclude_entries: set[str]) -> bool:
        rel_dirs_set = set(rel_dirs)
        for entry in exclude_entries:
            # gitignore-like behavior:
            # - "venv" excludes any folder named venv at any depth
            # - "src/generated" excludes that folder and everything inside it
            if "/" in entry:
                if rel_dir_path == entry or rel_dir_path.startswith(f"{entry}/"):
                    return True
            else:
                if entry in rel_dirs_set:
                    return True
        return False

    def parse_and_store(
        self,
        path: str,
        language: str,
        include_directories: list[str] | None = None,
        exclude_directories: list[str] | None = None,
    ) -> dict:
        """
        Parse the directory, wipe previous data, and persist fresh results.
        Returns a summary dict.
        """
        parser = ParserFactory.get_parser(language)
        parse_result: ParseResult = parser.parse_directory(path)

        include_dirs = self._normalize_dir_values(include_directories or [])
        exclude_entries = self._normalize_dir_values(exclude_directories or [])

        filtered_entities: list[ParsedEntity] = []
        for entity in parse_result.entities:
            if self._is_entity_included(path, entity.file_path, include_dirs, exclude_entries):
                filtered_entities.append(entity)

        kept_names = {entity.name for entity in filtered_entities}
        filtered_relationships = [
            rel
            for rel in parse_result.relationships
            if rel.source_name in kept_names and rel.target_name in kept_names
        ]

        # Clear existing data (MVP: full replace)
        self.db.query(Relationship).delete()
        self.db.query(Entity).delete()
        self.db.commit()

        # Insert entities and build a name → Entity map for relationship resolution
        name_to_entity: dict[str, Entity] = {}
        for pe in filtered_entities:
            entity = Entity(
                name=pe.name,
                type=pe.type,
                file_path=pe.file_path,
                code_text=pe.code_text,
                language=pe.language,
            )
            self.db.add(entity)
            # Keep the last seen entity for each name (duplicates exist in real codebases)
            name_to_entity[pe.name] = entity

        self.db.flush()  # assign PKs without committing

        # Insert relationships
        seen_rels: set = set()
        for pr in filtered_relationships:
            src = name_to_entity.get(pr.source_name)
            tgt = name_to_entity.get(pr.target_name)
            if src is None or tgt is None:
                continue  # skip unresolved references

            key = (src.id, tgt.id, pr.relationship_type)
            if key in seen_rels:
                continue
            seen_rels.add(key)

            rel = Relationship(
                source_entity_id=src.id,
                target_entity_id=tgt.id,
                relationship_type=pr.relationship_type,
            )
            self.db.add(rel)

        self.db.commit()

        return {
            "entities_stored": len(name_to_entity),
            "relationships_stored": len(seen_rels),
            "language": language,
            "path": path,
            "included_directories": sorted(include_dirs),
            "excluded_directories": sorted(exclude_entries),
        }
