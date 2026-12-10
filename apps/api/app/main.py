import os

from fastapi import FastAPI, HTTPException
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.exc import SQLAlchemyError

DEFAULT_DATABASE_URL = "postgresql+psycopg://kostara:local-dev-only@127.0.0.1:5432/kostara"


def create_app(engine: Engine | None = None) -> FastAPI:
    database_engine = engine or create_engine(
        os.getenv("DATABASE_URL", DEFAULT_DATABASE_URL),
        pool_pre_ping=True,
    )
    app = FastAPI(title="Kostara API", version="0.1.0")
    app.state.database_engine = database_engine

    @app.get("/health", tags=["health"])
    def health() -> dict[str, object]:
        try:
            with database_engine.connect() as connection:
                connection.execute(text("SELECT 1"))
        except SQLAlchemyError:
            raise HTTPException(
                status_code=503,
                detail={"status": "not_ready", "dependencies": {"database": "unavailable"}},
            ) from None

        return {"status": "ok", "dependencies": {"database": "ok"}}

    return app


app = create_app()