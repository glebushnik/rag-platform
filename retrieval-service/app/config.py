from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+asyncpg://raguser:ragpass@postgres:5432/ragplatform"
    embedding_model: str = "all-MiniLM-L6-v2"
    top_k: int = 10

    class Config:
        env_file = ".env"


settings = Settings()
