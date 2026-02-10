# routes/satu_sehat/oauth_satusehat.py

import requests
from extensions.db import get_db


# ==============================
# GET CONFIG FROM DATABASE
# ==============================
def get_satusehat_config():
    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT client_id, client_secret, oauth_url, fhir_base_url,organization_id
        FROM config_satusehat
        WHERE environment = 'sandbox'
        LIMIT 1
    """)
    
    row = cur.fetchone()
    cur.close()
    conn.close()

    if not row:
        raise Exception("Konfigurasi SATUSEHAT tidak ditemukan!")

    return {
        "client_id": row[0],
        "client_secret": row[1],
        "oauth_url": row[2],
        "fhir_base_url": row[3],
        "organization_id": row[4]  # 🔥 INI
    }



# ==============================
# REQUEST TOKEN BARU (SELALU)
# ==============================
def request_new_token():
    cfg = get_satusehat_config()

    print("=== DEBUG SATUSEHAT CONFIG ===")
    print("CLIENT ID   :", cfg["client_id"])
    print("SECRET      :", cfg["client_secret"])
    print("OAUTH URL   :", cfg["oauth_url"])
    print("==============================")

    params = {"grant_type": "client_credentials"}
    data = {
        "client_id": cfg["client_id"],
        "client_secret": cfg["client_secret"]
    }
    headers = {"Content-Type": "application/x-www-form-urlencoded"}

    response = requests.post(cfg["oauth_url"], params=params, data=data, headers=headers)

    print("DEBUG STATUS:", response.status_code)
    print("DEBUG RESPONSE:", response.text)

    if response.status_code != 200:
        raise Exception(f"OAuth gagal: {response.status_code} - {response.text}")

    return response.json()["access_token"]


# ==============================
# GET TOKEN — ALWAYS NEW
# ==============================
def get_token():
    return request_new_token()


# ==============================
# HEADER OTOMATIS (TOKEN FRESH)
# ==============================
def get_headers():
    token = request_new_token()
    return {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
        "Accept": "application/json"
    }
