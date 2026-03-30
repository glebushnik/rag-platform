from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+asyncpg://raguser:ragpass@postgres:5432/ragplatform"
    celery_broker_url: str = "redis://redis:6379/1"
    upload_dir: str = "/app/uploads"
    max_file_size_mb: int = 50

    class Config:
        env_file = ".env"


settings = Settings()
