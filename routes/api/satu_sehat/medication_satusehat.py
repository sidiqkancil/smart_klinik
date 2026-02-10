# ==========================================================
# routes/api/satu_sehat/medication_satusehat.py
# FINAL - CREATE MEDICATION (STG MODE, KFA DUMMY)
# ==========================================================

import requests
from extensions.db import get_db
from routes.api.satu_sehat.oauth_satusehat import (
    get_headers,
    get_satusehat_config
)

# ==========================================================
# BUILD PAYLOAD MEDICATION (FHIR)
# ==========================================================
def create_medication_payload(
    nama_obat,
    kfa_code,
    strength_value,
    obat_id,
    organization_id,
    strength_unit="mg",
    form_code="BS006",
    form_display="Tablet"
):
    return {
        "resourceType": "Medication",

        "identifier": [
            {
                "system": f"http://sys-ids.kemkes.go.id/medication/{organization_id}",
                "value": f"OBAT-{obat_id}"
            }
        ],

        "extension": [
            {
                "url": "https://fhir.kemkes.go.id/r4/StructureDefinition/MedicationType",
                "valueCodeableConcept": {
                    "coding": [
                        {
                            "system": "http://terminology.kemkes.go.id/CodeSystem/medication-type",
                            "code": "medication"
                        }
                    ]
                }
            }
        ],

        "meta": {
            "profile": [
                "https://fhir.kemkes.go.id/r4/StructureDefinition/Medication"
            ]
        },

        "status": "active",

        "form": {
            "coding": [
                {
                    "system": "http://terminology.kemkes.go.id/CodeSystem/medication-form",
                    "code": form_code,
                    "display": form_display
                }
            ]
        },

        "ingredient": [
            {
                "itemCodeableConcept": {
                    "coding": [
                        {
                            "system": "http://sys-ids.kemkes.go.id/kfa",
                            "code": str(kfa_code),
                            "display": nama_obat
                        }
                    ]
                },
                "isActive": True,
                "strength": {
                    "numerator": {
                        "value": strength_value,
                        "unit": strength_unit,
                        "system": "http://unitsofmeasure.org",
                        "code": strength_unit
                    },
                    "denominator": {
                        "value": 1,
                        "unit": form_display,
                        "system": "http://unitsofmeasure.org",
                        "code": form_display
                    }
                }
            }
        ]
    }



# ==========================================================
# POST MEDICATION KE SATUSEHAT
# ==========================================================
def post_medication_to_satusehat(payload):
    cfg = get_satusehat_config()
    url = f"{cfg['fhir_base_url']}/Medication"
    headers = get_headers()

    resp = requests.post(url, json=payload, headers=headers)

    print("=== POST MEDICATION ===")
    print("URL    :", url)
    print("STATUS :", resp.status_code)
    print("RESP   :", resp.text)

    if resp.status_code not in (200, 201):
        return False, resp.text

    return True, resp.json().get("id")


# ==========================================================
# MAIN FUNCTION
# DIPANGGIL DARI E-RESEP / SOAP
# ==========================================================
def ensure_medication_satusehat_exists(obat_id):
    """
    RULE (STG):
    - Kalau sudah ada satusehat_id → SKIP
    - Kalau belum:
        - pakai KFA dummy = obat_id
        - create Medication ke SATUSEHAT
    """

    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT
            obat_id,
            nama_obat,
            kekuatan,
            satusehat_id,
            kfa_code
        FROM obat_mst
        WHERE obat_id = %s
        LIMIT 1
    """, (obat_id,))

    row = cur.fetchone()
    if not row:
        cur.close()
        conn.close()
        return False, "Obat tidak ditemukan"

    (
        obat_id,
        nama_obat,
        kekuatan,
        satusehat_id,
        kfa_code
    ) = row

    # ======================================================
    # JIKA SUDAH ADA → SKIP
    # ======================================================
    if satusehat_id:
        cur.close()
        conn.close()
        return True, satusehat_id

    # ======================================================
    # KFA DUMMY (STG)
    # ======================================================
    if not kfa_code:
        kfa_code = str(obat_id)

        cur.execute("""
            UPDATE obat_mst
            SET kfa_code = %s
            WHERE obat_id = %s
        """, (kfa_code, obat_id))

        conn.commit()
        print(f"⚠️ STG MODE: set KFA dummy = {kfa_code}")

    # ======================================================
    # BUILD & POST MEDICATION
    # ======================================================
    strength_value = (
        int("".join(filter(str.isdigit, kekuatan)))
        if kekuatan else 1
    )

    cfg = get_satusehat_config()
    organization_id = cfg["organization_id"]
    payload = create_medication_payload(
        nama_obat=nama_obat,
        kfa_code=kfa_code,
        strength_value=strength_value,
        obat_id=obat_id,
        organization_id=organization_id
        )

    ok, result = post_medication_to_satusehat(payload)
    if not ok:
        cur.close()
        conn.close()
        return False, result

    # ======================================================
    # SIMPAN ID SATUSEHAT
    # ======================================================
    cur.execute("""
        UPDATE obat_mst
        SET satusehat_id = %s
        WHERE obat_id = %s
    """, (result, obat_id))

    conn.commit()
    cur.close()
    conn.close()

    return True, result

