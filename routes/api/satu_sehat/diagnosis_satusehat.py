import requests
from datetime import datetime, timezone

from extensions.db import get_db
from routes.api.satu_sehat.oauth_satusehat import (
    get_headers,
    get_satusehat_config
)

# ==========================================================
# PAYLOAD BUILDER - CONDITION (ICD-10)
# ==========================================================
def create_condition_diagnosis_payload(
    patient_id,
    patient_name,
    encounter_id,
    practitioner_id,
    practitioner_name,
    icd10_code,
    icd10_name,
    is_primary,
    recorded_time
):
    return {
        "resourceType": "Condition",

        "clinicalStatus": {
            "coding": [{
                "system": "http://terminology.hl7.org/CodeSystem/condition-clinical",
                "code": "active",
                "display": "Active"
            }]
        },

        "category": [{
            "coding": [{
                "system": "http://terminology.hl7.org/CodeSystem/condition-category",
                "code": "encounter-diagnosis",
                "display": "Encounter Diagnosis"
            }]
        }],

        "code": {
            "coding": [{
                "system": "http://hl7.org/fhir/sid/icd-10",
                "code": icd10_code,
                "display": icd10_name
            }],
            "text": icd10_name
        },

        "subject": {
            "reference": f"Patient/{patient_id}",
            "display": patient_name
        },

        "encounter": {
            "reference": f"Encounter/{encounter_id}"
        },

        "recordedDate": recorded_time,

        "recorder": {
            "reference": f"Practitioner/{practitioner_id}",
            "display": practitioner_name
        },

        "note": [{
            "text": "Diagnosis Utama" if is_primary else "Diagnosis Sekunder"
        }]
    }


# ==========================================================
# PAYLOAD BUILDER - PROCEDURE (ICD-9)
# ==========================================================
def create_procedure_icd9_payload(
    patient_id,
    patient_name,
    encounter_id,
    practitioner_id,
    practitioner_name,
    icd9_code,
    icd9_name,
    performed_time
):
    return {
        "resourceType": "Procedure",

        "status": "completed",

        "category": {
            "coding": [{
                "system": "http://snomed.info/sct",
                "code": "103693007",
                "display": "Diagnostic procedure"
            }]
        },

        "code": {
            "coding": [{
                "system": "http://hl7.org/fhir/sid/icd-9-cm",
                "code": icd9_code,
                "display": icd9_name
            }],
            "text": icd9_name
        },

        "subject": {
            "reference": f"Patient/{patient_id}",
            "display": patient_name
        },

        "encounter": {
            "reference": f"Encounter/{encounter_id}"
        },

        "performedDateTime": performed_time,

        "performer": [{
            "actor": {
                "reference": f"Practitioner/{practitioner_id}",
                "display": practitioner_name
            }
        }]
    }


# ==========================================================
# POST HELPERS
# ==========================================================
def post_condition_to_satusehat(payload):
    cfg = get_satusehat_config()
    url = f"{cfg['fhir_base_url']}/Condition"
    headers = get_headers()

    resp = requests.post(url, json=payload, headers=headers)

    print("=== POST CONDITION DIAGNOSIS ===")
    print("URL    :", url)
    print("STATUS :", resp.status_code)
    print("RESP   :", resp.text)

    if resp.status_code not in (200, 201):
        return False, resp.text

    return True, resp.json().get("id")


def post_procedure_to_satusehat(payload):
    cfg = get_satusehat_config()
    url = f"{cfg['fhir_base_url']}/Procedure"
    headers = get_headers()

    resp = requests.post(url, json=payload, headers=headers)

    print("=== POST PROCEDURE ICD-9 ===")
    print("URL    :", url)
    print("STATUS :", resp.status_code)
    print("RESP   :", resp.text)

    if resp.status_code not in (200, 201):
        return False, resp.text

    return True, resp.json().get("id")


# ==========================================================
# MAIN - ICD-10 → CONDITION
# ==========================================================
def send_diagnosis_icd10_from_db(soap_id):
    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT
            d.id,
            d.satusehat_condition_id,
            d.diagnosa_utama,
            icd.diagnosa_x_kode,
            icd.diagnosa_x_nama,

            kt.satusehat_encounter_id,

            p.satusehat_id,
            p.nama_lengkap,

            dr.satusehat_id,
            dr.nama_dokter

        FROM soap_diagnosa_icd10_trx d
        JOIN diagnosa_x_mst icd ON icd.diagnosa_x_id = d.diagnosa_x_id
        JOIN soap_trx s ON s.soap_id = d.soap_id
        JOIN kunjungan_trx kt ON kt.kunjungan_id = s.kunjungan_id
        JOIN pasien_mst p ON p.pasien_id = kt.pasien_id
        JOIN dokter_mst dr ON dr.dokter_id = s.dokter_id
        WHERE d.soap_id = %s
    """, (soap_id,))

    rows = cur.fetchall()

    if not rows:
        cur.close()
        conn.close()
        return True, "Tidak ada diagnosis ICD-10"

    for row in rows:
        (
            trx_id,
            satusehat_condition_id,
            is_primary,
            icd_code,
            icd_name,
            encounter_id,
            patient_id,
            patient_name,
            practitioner_id,
            practitioner_name
        ) = row

        if satusehat_condition_id:
            continue

        if not encounter_id or not patient_id or not practitioner_id:
            continue

        payload = create_condition_diagnosis_payload(
            patient_id=patient_id,
            patient_name=patient_name,
            encounter_id=encounter_id,
            practitioner_id=practitioner_id,
            practitioner_name=practitioner_name,
            icd10_code=icd_code,
            icd10_name=icd_name,
            is_primary=is_primary,
            recorded_time=datetime.now(timezone.utc).isoformat()
        )

        ok, result = post_condition_to_satusehat(payload)
        if not ok:
            continue

        cur.execute("""
            UPDATE soap_diagnosa_icd10_trx
            SET satusehat_condition_id = %s
            WHERE id = %s
        """, (result, trx_id))

        conn.commit()

    cur.close()
    conn.close()
    return True, "Diagnosis ICD-10 selesai"


# ==========================================================
# MAIN - ICD-9 → PROCEDURE
# ==========================================================
def send_procedure_icd9_from_db(soap_id):
    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT
            d.id,
            d.satusehat_procedure_id,
            icd.diagnosa_ix_kode,
            icd.diagnosa_ix_nama,

            kt.satusehat_encounter_id,

            p.satusehat_id,
            p.nama_lengkap,

            dr.satusehat_id,
            dr.nama_dokter

        FROM soap_diagnosa_icd9_trx d
        JOIN diagnosa_ix_mst icd ON icd.diagnosa_ix_id = d.diagnosa_ix_id
        JOIN soap_trx s ON s.soap_id = d.soap_id
        JOIN kunjungan_trx kt ON kt.kunjungan_id = s.kunjungan_id
        JOIN pasien_mst p ON p.pasien_id = kt.pasien_id
        JOIN dokter_mst dr ON dr.dokter_id = s.dokter_id
        WHERE d.soap_id = %s
    """, (soap_id,))

    rows = cur.fetchall()

    if not rows:
        cur.close()
        conn.close()
        return True, "Tidak ada ICD-9"

    for row in rows:
        (
            trx_id,
            satusehat_procedure_id,
            icd_code,
            icd_name,
            encounter_id,
            patient_id,
            patient_name,
            practitioner_id,
            practitioner_name
        ) = row

        if satusehat_procedure_id:
            continue

        if not encounter_id or not patient_id or not practitioner_id:
            continue

        payload = create_procedure_icd9_payload(
            patient_id=patient_id,
            patient_name=patient_name,
            encounter_id=encounter_id,
            practitioner_id=practitioner_id,
            practitioner_name=practitioner_name,
            icd9_code=icd_code,
            icd9_name=icd_name,
            performed_time=datetime.now(timezone.utc).isoformat()
        )

        ok, result = post_procedure_to_satusehat(payload)
        if not ok:
            continue

        cur.execute("""
            UPDATE soap_diagnosa_icd9_trx
            SET satusehat_procedure_id = %s
            WHERE id = %s
        """, (result, trx_id))

        conn.commit()

    cur.close()
    conn.close()
    return True, "ICD-9 Procedure selesai"
