import os

from pydantic_settings import BaseSettings

class Settings(BaseSettings):

    PROJECT_NAME: str = "Engine Room"

    WS_HOST: str = "0.0.0.0"

    WS_PORT: int = 8000

    class Config:

        env_file = ".env"

settings = Settings()