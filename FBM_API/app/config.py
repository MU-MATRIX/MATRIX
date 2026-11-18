from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Loaded from environment variables (prefix FBM_) or a .env file."""

    database_url: str = "sqlite+aiosqlite:///./warehouse.db"
    api_key: str = "dev-key-change-me"
    low_pallet_weight_lbs: float = 50.0

    model_config = SettingsConfigDict(env_prefix="FBM_", env_file=".env")


settings = Settings()
