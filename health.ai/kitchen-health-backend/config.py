from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import Optional

class Settings(BaseSettings):
    PROJECT_NAME: str = "SafeFood-AI Backend"
    API_V1_STR: str = "/api/v1"
    
    # Database Configuration
    POSTGRES_SERVER: Optional[str] = "localhost"
    POSTGRES_USER: Optional[str] = "postgres"
    POSTGRES_PASSWORD: Optional[str] = "password"
    POSTGRES_DB: Optional[str] = "health_db"
    DATABASE_URL: Optional[str] = None

    # AI & External Services
    GEMINI_API_KEY: Optional[str] = "dummy_key"
    MCP_SERVER_URL: str = "http://mcp-server:8001"

    model_config = SettingsConfigDict(env_file=".env", case_sensitive=True)

    def assemble_db_url(self):
        self.DATABASE_URL = f"postgresql://{self.POSTGRES_USER}:{self.POSTGRES_PASSWORD}@{self.POSTGRES_SERVER}/{self.POSTGRES_DB}"
        return self.DATABASE_URL

settings = Settings()