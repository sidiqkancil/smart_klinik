from flask import Blueprint, request, jsonify
import requests
from extensions.db import get_db
from routes.api.satu_sehat.oauth_satusehat import get_headers, get_satusehat_config


# ==========================================================
# CARI PRACTITIONER DI SATUSEHAT BERDASARKAN NIK
# ==========================================================
def find_practitioner_in_satusehat(nik):
    cfg = get_satusehat_config()
    url = f"{cfg['fhir_base_url']}/Practitioner?identifier=https://fhir.kemkes.go.id/id/nik|{nik}"

    headers = get_headers()
    res = requests.get(url, headers=headers)

    print("=== DEBUG PATIENT SEARCH ===")
    print("URL:", url)
    print("STATUS:", res.status_code)
    print("RESPONSE:", res.text)

    if res.status_code != 200:
        return None

    data = res.json()

    # Tidak ada hasil
    if "entry" not in data:
        return None

    patient_id = data["entry"][0]["resource"]["id"]
    return patient_id




# ==========================================================
# BLUEPRINT API
# ==========================================================
dokter_satusehat_api = Blueprint(
    "dokter_satusehat_api",
    __name__,
    url_prefix="/api/satu-sehat/dokter"
)


@dokter_satusehat_api.route("/find", methods=["GET"])
def api_find_practitioner():
    nik = request.args.get("nik")

    if not nik:
        return jsonify({"error": "NIK wajib diisi"}), 400

    result = find_practitioner_in_satusehat(nik)

    return jsonify({
        "nik": nik,
        "found": result is not None,
        "practitioner_id": result
    })
