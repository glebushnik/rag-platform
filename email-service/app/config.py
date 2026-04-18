from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+asyncpg://raguser:ragpass@postgres:5432/ragplatform"
    redis_url: str = "redis://redis:6379/0"
    # SMTP
    smtp_host: str = "mailhog"
    smtp_port: int = 1025
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_use_tls: bool = False
    mail_from: str = "noreply@growinai.local"
    mail_from_name: str = "GrowinAI"
    # Frontend URL for verification links
    frontend_url: str = "http://localhost:3000"
    # Token expiry (hours)
    verification_token_hours: int = 24

    class Config:
        env_file = ".env"


settings = Settings()
