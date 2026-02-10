# ==========================================================
# routes/api/satu_sehat/eresep_satusehat.py
# FINAL - E-RESEP → SATUSEHAT (MedicationRequest)
# NON RACIK | REFER MASTER MEDICATION
# ==========================================================

import requests
from datetime import datetime, timezone
import re

from extensions.db import get_db
from routes.api.satu_sehat.oauth_satusehat import (
    get_headers,
    get_satusehat_config
)
from routes.api.satu_sehat.medication_satusehat import (
    ensure_medication_satusehat_exists
)
from decimal import Decimal

def json_safe(data):
    if isinstance(data, Decimal):
        return float(data)
    if isinstance(data, dict):
        return {k: json_safe(v) for k, v in data.items()}
    if isinstance(data, list):
        return [json_safe(v) for v in data]
    return data


# ==========================================================
# UTIL: PARSE KEKUATAN
# ==========================================================
def parse_kekuatan(kekuatan):
    if not kekuatan:
        return 1, "TAB", "http://terminology.hl7.org/CodeSystem/v3-orderableDrugForm"

    teks = kekuatan.lower()
    angka = re.findall(r"\d+", teks)
    if not angka:
        return 1, "TAB", "http://terminology.hl7.org/CodeSystem/v3-orderableDrugForm"

    value = int(angka[0])

    if "mg" in teks:
        return value, "mg", "http://unitsofmeasure.org"
    if "ml" in teks:
        return value, "ml", "http://unitsofmeasure.org"

    return value, "TAB", "http://terminology.hl7.org/CodeSystem/v3-orderableDrugForm"


# ==========================================================
# BUILD PAYLOAD MEDICATION REQUEST (1 OBAT)
# ==========================================================
def create_medication_request_payload(
    patient_id,
    patient_name,
    encounter_id,
    practitioner_id,
    practitioner_name,
    authored_on,
    eresep_id,
    med,
    org_id
):
    return {
        "resourceType": "MedicationRequest",

        "identifier": [
            {
                "system": f"http://sys-ids.kemkes.go.id/prescription/{org_id}",
                "use": "official",
                "value": f"ERESP-{eresep_id}-{med['obat_id']}"
            }
        ],

        "status": "completed",
        "intent": "order",

        "subject": {
            "reference": f"Patient/{patient_id}",
            "display": patient_name
        },

        "encounter": {
            "reference": f"Encounter/{encounter_id}"
        },

        "authoredOn": authored_on,

        "requester": {
            "reference": f"Practitioner/{practitioner_id}",
            "display": practitioner_name
        },

        # 🔥 INI KUNCI UTAMA
        "medicationReference": {
            "reference": f"Medication/{med['satusehat_med_id']}",
            "display": med["medication_name"]
        },

        "dosageInstruction": [
            {
                "text": med["dosage_text"],
                "doseAndRate": [
                    {
                        "doseQuantity": {
                            "value": 1,
                            "unit": "TAB",
                            "system": "http://terminology.hl7.org/CodeSystem/v3-orderableDrugForm",
                            "code": "TAB"
                        }
                    }
                ]
            }
        ],

        "dispenseRequest": {
            "quantity": {
                "value": med["quantity"],
                "unit": "TAB",
                "system": "http://terminology.hl7.org/CodeSystem/v3-orderableDrugForm",
                "code": "TAB"
            },
            "performer": {
                "reference": f"Organization/{org_id}"
            }
        }
    }


# ==========================================================
# POST MEDICATION REQUEST
# ==========================================================
def post_medication_request(payload):
    cfg = get_satusehat_config()
    url = f"{cfg['fhir_base_url']}/MedicationRequest"
    headers = get_headers()

    payload = json_safe(payload)
    resp = requests.post(url, json=payload, headers=headers)


    print("=== POST MEDICATION REQUEST ===")
    print("STATUS:", resp.status_code)
    print("RESP  :", resp.text)

    if resp.status_code not in (200, 201):
        return False, resp.text

    return True, resp.json().get("id")


# ==========================================================
# MAIN FUNCTION
# ==========================================================
def send_eresep_from_db(soap_id):
    cfg = get_satusehat_config()
    org_id = cfg["organization_id"]

    conn = get_db()
    cur = conn.cursor()

    # ===============================
    # HEADER (TANPA MR ID)
    # ===============================
    cur.execute("""
        SELECT
            er.eresep_id,
            kt.satusehat_encounter_id,
            p.satusehat_id,
            p.nama_lengkap,
            d.satusehat_id,
            d.nama_dokter
        FROM eresep_trx er
        JOIN soap_trx s       ON s.soap_id = er.soap_id
        JOIN kunjungan_trx kt ON kt.kunjungan_id = s.kunjungan_id
        JOIN pasien_mst p     ON p.pasien_id = kt.pasien_id
        JOIN dokter_mst d     ON d.dokter_id = s.dokter_id
        WHERE er.soap_id = %s
        LIMIT 1
    """, (soap_id,))

    header = cur.fetchone()
    if not header:
        cur.close()
        conn.close()
        return True, "Tidak ada e-resep"

    (
        eresep_id,
        encounter_id,
        patient_id,
        patient_name,
        practitioner_id,
        practitioner_name
    ) = header

    # ===============================
    # DETAIL OBAT (YANG BELUM SENT)
    # ===============================
    cur.execute("""
        SELECT
            ed.detail_id,
            ed.obat_id,
            o.nama_obat,
            o.kekuatan,
            ed.qty_diminta,
            ed.signa
        FROM eresep_detail ed
        JOIN obat_mst o ON o.obat_id = ed.obat_id
        WHERE ed.eresep_id = %s
          AND ed.satusehat_status IS DISTINCT FROM 'SENT'
        ORDER BY ed.detail_id
    """, (eresep_id,))

    rows = cur.fetchall()
    if not rows:
        cur.close()
        conn.close()
        return True, "Semua obat sudah terkirim"

    # ===============================
    # LOOP PER OBAT
    # ===============================
    for row in rows:
        detail_id, obat_id, nama_obat, kekuatan, qty, signa = row

        # pastikan master obat
        ok, satusehat_med_id = ensure_medication_satusehat_exists(obat_id)
        if not ok:
            cur.close()
            conn.close()
            return False, satusehat_med_id

        strength_value, strength_unit, strength_system = parse_kekuatan(kekuatan)

        med = {
            "obat_id": obat_id, 
            "medication_name": nama_obat,
            "satusehat_med_id": satusehat_med_id,
            "dosage_text": signa or "-",
            "quantity": float(qty),
            "strength": strength_value,
            "strength_unit": strength_unit,
            "strength_system": strength_system
        }

        payload = create_medication_request_payload(
            patient_id=patient_id,
            patient_name=patient_name,
            encounter_id=encounter_id,
            practitioner_id=practitioner_id,
            practitioner_name=practitioner_name,
            authored_on=datetime.now(timezone.utc).isoformat(),
            eresep_id=eresep_id,
            med=med,
            org_id=org_id
        )

        ok, mr_id = post_medication_request(payload)
        if not ok:
            cur.close()
            conn.close()
            return False, "Gagal kirim MedicationRequest"

        # SIMPAN KE DETAIL
        cur.execute("""
            UPDATE eresep_detail
            SET
                satusehat_medication_request_id = %s,
                satusehat_status = 'SENT'
            WHERE detail_id = %s
        """, (mr_id, detail_id))

    conn.commit()
    cur.close()
    conn.close()

    return True, "E-Resep terkirim ke SATUSEHAT"
