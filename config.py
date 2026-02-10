import os

class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "rahasia123")

    DB_HOST = os.getenv("DB_HOST")

    _port = os.getenv("DB_PORT")
    DB_PORT = int(_port) if _port and _port.isdigit() else 5432

    DB_NAME = os.getenv("DB_NAME")
    DB_USER = os.getenv("DB_USER")
    DB_PASS = os.getenv("DB_PASS")
