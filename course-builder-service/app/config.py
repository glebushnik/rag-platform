from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+asyncpg://raguser:ragpass@postgres:5432/ragplatform"
    retrieval_service_url: str = "http://retrieval-service:8004"
    # Yandex AI Studio
    yandex_api_key: str = ""
    yandex_folder_id: str = ""
    yandex_llm_model: str = "qwen3-235b-a22b-fp8/latest"
    yandex_api_base: str = "https://ai.api.cloud.yandex.net/v1"

    class Config:
        env_file = ".env"


settings = Settings()
