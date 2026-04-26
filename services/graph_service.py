from sqlalchemy.orm import Session

from database.models import Entity, Relationship


class GraphService:
    def __init__(self, db: Session):
        self.db = db

    def get_graph(self) -> dict:
        """
        Return a Cytoscape-compatible graph payload.

        Nodes carry: id, label, type, file
        Edges carry: source, target, type
        """
        entities = self.db.query(Entity).all()
        relationships = self.db.query(Relationship).all()

        nodes = [
            {
                "id": str(e.id),
                "label": e.name,
                "type": e.type,
                "file": e.file_path,
                "language": e.language,
            }
            for e in entities
        ]

        edges = [
            {
                "id": str(r.id),
                "source": str(r.source_entity_id),
                "target": str(r.target_entity_id),
                "type": r.relationship_type,
            }
            for r in relationships
        ]

        return {"nodes": nodes, "edges": edges}
