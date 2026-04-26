import os

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from database.db import get_db
from database.models import Entity
from services.parser_service import ParserService
from services.graph_service import GraphService

router = APIRouter()


# ─── Request / Response schemas ────────────────────────────────────────────────

class ParseRequest(BaseModel):
    path: str
    language: str
    include_directories: list[str] = Field(default_factory=list)
    exclude_directories: list[str] = Field(default_factory=list)


# ─── Routes ────────────────────────────────────────────────────────────────────

@router.post("/parse", summary="Parse a source directory and store extracted entities")
def parse(request: ParseRequest, db: Session = Depends(get_db)):
    try:
        service = ParserService(db)
        summary = service.parse_and_store(
            request.path,
            request.language,
            include_directories=request.include_directories,
            exclude_directories=request.exclude_directories,
        )
        return JSONResponse(content={"status": "ok", "summary": summary})
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@router.get("/directories", summary="List directories under a source path")
def list_directories(path: str):
    if not path:
        raise HTTPException(status_code=400, detail="Path is required")

    if not os.path.exists(path):
        raise HTTPException(status_code=404, detail=f"Path not found: {path}")
    if not os.path.isdir(path):
        raise HTTPException(status_code=400, detail=f"Not a directory: {path}")

    directories: list[str] = []
    for root, dirs, _files in os.walk(path):
        for dirname in dirs:
            full_dir = os.path.join(root, dirname)
            rel_dir = os.path.relpath(full_dir, path)
            if rel_dir != ".":
                directories.append(rel_dir.replace("\\", "/"))

    directories = sorted(set(directories))
    return JSONResponse(content={"directories": directories})


@router.get("/graph", summary="Return the full entity/relationship graph")
def get_graph(db: Session = Depends(get_db)):
    service = GraphService(db)
    return JSONResponse(content=service.get_graph())


@router.get("/entity/{entity_id}", summary="Return code text for a single entity")
def get_entity(entity_id: int, db: Session = Depends(get_db)):
    entity: Entity | None = db.query(Entity).filter(Entity.id == entity_id).first()
    if entity is None:
        raise HTTPException(status_code=404, detail=f"Entity {entity_id} not found")
    return JSONResponse(content=entity.to_dict())
