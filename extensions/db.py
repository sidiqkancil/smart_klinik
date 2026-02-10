import psycopg2
from flask import current_app

def get_db():
    cfg = current_app.config
    print("DB HOST:", cfg["DB_HOST"])

    return psycopg2.connect(
        host=cfg["DB_HOST"],
        port=cfg["DB_PORT"],
        database=cfg["DB_NAME"],
        user=cfg["DB_USER"],
        password=cfg["DB_PASS"]
    )
