from typing import Dict, List, Optional

from .models import Position


class PositionRepository:
    """In-memory CRUD repository."""

    def __init__(self) -> None:
        self._positions: Dict[int, Position] = {}

    def list_all(self) -> List[Position]:
        return list(self._positions.values())

    def get(self, position_id: int) -> Optional[Position]:
        return self._positions.get(position_id)

    def save(self, position: Position) -> Position:
        self._positions[position.id] = position
        return position

    def delete(self, position_id: int) -> None:
        self._positions.pop(position_id, None)
