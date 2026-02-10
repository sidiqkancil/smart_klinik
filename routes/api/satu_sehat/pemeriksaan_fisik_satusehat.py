# ==========================================================
# routes/api/satu_sehat/pemeriksaan_fisik_satusehat.py
# FINAL - PEMERIKSAAN FISIK (OBSERVATION)
# ==========================================================

import requests
from datetime import datetime, timezone

from extensions.db import get_db
from routes.api.satu_sehat.oauth_satusehat import (
    get_headers,
    get_satusehat_config
)

# ==========================================================
# MAP PEMERIKSAAN FISIK -> LOINC
# ==========================================================
OBS_MAP = {
    "td_sistolik": {
        "loinc": "8480-6",
        "display": "Systolic blood pressure",
        "unit": "mmHg",
        "column": "satusehat_obs_td_sistolik_id"
    },
    "td_diastolik": {
        "loinc": "8462-4",
        "display": "Diastolic blood pressure",
        "unit": "mmHg",
        "column": "satusehat_obs_td_diastolik_id"
    },
    "nadi": {
        "loinc": "8867-4",
        "display": "Heart rate",
        "unit": "beats/minute",
        "column": "satusehat_obs_nadi_id"
    },
    "rr": {
        "loinc": "9279-1",
        "display": "Respiratory rate",
        "unit": "breaths/minute",
        "column": "satusehat_obs_rr_id"
    },
    "suhu": {
        "loinc": "8310-5",
        "display": "Body temperature",
        "unit": "Cel",
        "column": "satusehat_obs_suhu_id"
    },
    "bb": {
        "loinc": "29463-7",
        "display": "Body weight",
        "unit": "kg",
        "column": "satusehat_obs_bb_id"
    },
    "tb": {
        "loinc": "8302-2",
        "display": "Body height",
        "unit": "cm",
        "column": "satusehat_obs_tb_id"
    }
}

# ==========================================================
# BUILD OBSERVATION PAYLOAD
# ==========================================================
def create_observation_payload(
    patient_id,
    patient_name,
    encounter_id,
    practitioner_id,
    practitioner_name,
    loinc_code,
    display,
    value,
    unit,
    effective_time
):
    return {
        "resourceType": "Observation",
        "status": "final",
        "category": [
            {
                "coding": [
                    {
                        "system": "http://terminology.hl7.org/CodeSystem/observation-category",
                        "code": "vital-signs",
                        "display": "Vital Signs"
                    }
                ]
            }
        ],
        "code": {
            "coding": [
                {
                    "system": "http://loinc.org",
                    "code": loinc_code,
                    "display": display
                }
            ]
        },
        "subject": {
            "reference": f"Patient/{patient_id}",
            "display": patient_name
        },
        "encounter": {
            "reference": f"Encounter/{encounter_id}"
        },
        "effectiveDateTime": effective_time,
        "performer": [
            {
                "reference": f"Practitioner/{practitioner_id}",
                "display": practitioner_name
            }
        ],
        "valueQuantity": {
            "value": float(value),
            "unit": unit,
            "system": "http://unitsofmeasure.org",
            "code": unit
        }
    }

# ==========================================================
# POST OBSERVATION
# ==========================================================
def post_observation(payload):
    cfg = get_satusehat_config()
    url = f"{cfg['fhir_base_url']}/Observation"
    headers = get_headers()

    resp = requests.post(url, json=payload, headers=headers)

    print("=== POST OBSERVATION ===")
    print("STATUS :", resp.status_code)
    print("RESP   :", resp.text)

    if resp.status_code not in (200, 201):
        return False, resp.text

    return True, resp.json().get("id")

# ==========================================================
# MAIN FUNCTION
# DIPANGGIL DARI soap.py (SETELAH COMMIT)
# ==========================================================
def send_pemeriksaan_fisik_from_db(soap_id):
    """
    RULE:
    - kirim hanya jika:
        - encounter SATUSEHAT ada
        - value tidak kosong
        - satusehat_obs_xxx_id masih NULL
    """

    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT
            f.td_sistolik,
            f.td_diastolik,
            f.nadi,
            f.rr,
            f.suhu,
            f.bb,
            f.tb,

            f.satusehat_obs_td_sistolik_id,
            f.satusehat_obs_td_diastolik_id,
            f.satusehat_obs_nadi_id,
            f.satusehat_obs_rr_id,
            f.satusehat_obs_suhu_id,
            f.satusehat_obs_bb_id,
            f.satusehat_obs_tb_id,

            kt.satusehat_encounter_id,

            p.satusehat_id AS patient_id,
            p.nama_lengkap AS patient_name,

            d.satusehat_id AS practitioner_id,
            d.nama_dokter  AS practitioner_name
        FROM soap_fisik_trx f
        JOIN soap_trx s       ON s.soap_id = f.soap_id
        JOIN kunjungan_trx kt ON kt.kunjungan_id = s.kunjungan_id
        JOIN pasien_mst p     ON p.pasien_id = kt.pasien_id
        JOIN dokter_mst d     ON d.dokter_id = s.dokter_id
        WHERE f.soap_id = %s
        LIMIT 1
    """, (soap_id,))

    row = cur.fetchone()
    if not row:
        cur.close()
        conn.close()
        return False, "Data pemeriksaan fisik tidak ditemukan"

    (
        td_sys, td_dia, nadi, rr, suhu, bb, tb,
        id_sys, id_dia, id_nadi, id_rr, id_suhu, id_bb, id_tb,
        encounter_id,
        patient_id, patient_name,
        practitioner_id, practitioner_name
    ) = row

    if not encounter_id:
        cur.close()
        conn.close()
        return False, "Encounter SATUSEHAT belum ada"

    values = {
        "td_sistolik": (td_sys, id_sys),
        "td_diastolik": (td_dia, id_dia),
        "nadi": (nadi, id_nadi),
        "rr": (rr, id_rr),
        "suhu": (suhu, id_suhu),
        "bb": (bb, id_bb),
        "tb": (tb, id_tb)
    }

    effective_time = datetime.now(timezone.utc).isoformat()

    for key, (value, satusehat_id) in values.items():
        if not value or satusehat_id:
            continue

        cfg = OBS_MAP[key]

        payload = create_observation_payload(
            patient_id,
            patient_name,
            encounter_id,
            practitioner_id,
            practitioner_name,
            cfg["loinc"],
            cfg["display"],
            value,
            cfg["unit"],
            effective_time
        )

        ok, result = post_observation(payload)
        if not ok:
            cur.close()
            conn.close()
            return False, result

        cur.execute(f"""
            UPDATE soap_fisik_trx
            SET {cfg['column']} = %s
            WHERE soap_id = %s
        """, (result, soap_id))

        conn.commit()

    cur.close()
    conn.close()
    return True, "Pemeriksaan fisik berhasil dikirim ke SATUSEHAT"
