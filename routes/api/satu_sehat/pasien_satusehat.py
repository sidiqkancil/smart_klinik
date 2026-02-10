from flask import Blueprint, jsonify, request
from extensions.db import get_db
from routes.api.satu_sehat.oauth_satusehat import get_headers, get_satusehat_config
import requests

# ==========================================================
# CARI PASIEN DI SATUSEHAT BERDASARKAN NIK
# ==========================================================
def find_patient_in_satusehat(nik):
    cfg = get_satusehat_config()
    url = f"{cfg['fhir_base_url']}/Patient?identifier=https://fhir.kemkes.go.id/id/nik|{nik}"

    headers = get_headers()
    res = requests.get(url, headers=headers)

    print("=== DEBUG PATIENT SEARCH ===")
    print("URL:", url)
    print("STATUS:", res.status_code)
    print("RESPONSE:", res.text)

    if res.status_code != 200:
        return None

    data = res.json()

    # Tidak ada data pasien
    if "entry" not in data:
        return None

    patient_id = data["entry"][0]["resource"]["id"]
    return patient_id


# ==========================================================
# BLUEPRINT API
# ==========================================================
pasien_satusehat_api = Blueprint(
    "pasien_satusehat_api",
    __name__,
    url_prefix="/api/satu-sehat/pasien"
)

@pasien_satusehat_api.route("/find", methods=["GET"])
def api_find_patient():
    nik = request.args.get("nik")

    if not nik:
        return jsonify({"error": "NIK wajib diisi"}), 400

    result = find_patient_in_satusehat(nik)

    return jsonify({
        "nik": nik,
        "found": result is not None,
        "patient_id": result
    })
