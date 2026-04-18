from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    auth_service_url: str = "http://auth-service:8080"
    ingestion_service_url: str = "http://ingestion-service:8001"
    embedding_service_url: str = "http://embedding-service:8003"
    retrieval_service_url: str = "http://retrieval-service:8004"
    course_builder_service_url: str = "http://course-builder-service:8005"
    email_service_url: str = "http://email-service:8006"
    notifications_service_url: str = "http://notifications-service:8007"
    jwt_secret: str = "supersecretkey32charsminimumhereXX"
    jwt_algorithm: str = "HS256"

    class Config:
        env_file = ".env"


settings = Settings()
