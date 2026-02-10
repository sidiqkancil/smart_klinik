# ================================
# routes/api/satu_sehat/encounter_satusehat_inprogress.py
# FINAL - JANGAN DIEDIT LAGI
# ================================
import requests
from datetime import datetime, timezone, timedelta
from routes.api.satu_sehat.oauth_satusehat import get_headers, get_satusehat_config


from routes.api.satu_sehat.oauth_satusehat import (
    get_headers,
    get_satusehat_config
)
import requests
def create_encounter_inprogress_full_payload(
    encounter_id,
    registration_id,
    org_id,
    arrived_at,
    inprogress_at,
    patient_id,
    patient_name,
    practitioner_id,
    practitioner_name,
    location_id,
    location_name,
):
    return {
        "resourceType": "Encounter",
        "id": encounter_id,

        "identifier": [
            {
                "system": f"http://sys-ids.kemkes.go.id/encounter/{org_id}",
                "value": registration_id
            }
        ],

        "status": "in-progress",

        "class": {
            "system": "http://terminology.hl7.org/CodeSystem/v3-ActCode",
            "code": "AMB",
            "display": "ambulatory"
        },

        "subject": {
            "reference": f"Patient/{patient_id}",
            "display": patient_name
        },

        "participant": [
            {
                "type": [
                    {
                        "coding": [
                            {
                                "system": "http://terminology.hl7.org/CodeSystem/v3-ParticipationType",
                                "code": "ATND"
                            }
                        ]
                    }
                ],
                "individual": {
                    "reference": f"Practitioner/{practitioner_id}",
                    "display": practitioner_name
                }
            }
        ],

        "period": {
            "start": arrived_at
        },

        "location": [
            {
                "location": {
                    "reference": f"Location/{location_id}",
                    "display": location_name
                },
                "period": {
                    "start": inprogress_at
                }
            }
        ],

        "statusHistory": [
            {
                "status": "arrived",
                "period": {
                    "start": arrived_at,
                    "end": inprogress_at
                }
            },
            {
                "status": "in-progress",
                "period": {
                    "start": inprogress_at
                }
            }
        ],

        "serviceProvider": {
            "reference": f"Organization/{org_id}"
        }
    }


def put_encounter_inprogress_to_satusehat(encounter_id, payload):
    config = get_satusehat_config()
    url = f"{config['fhir_base_url']}/Encounter/{encounter_id}"
    headers = get_headers()

    resp = requests.put(url, json=payload, headers=headers)

    print("=== PUT ENCOUNTER IN-PROGRESS ===")
    print("URL:", url)
    print("STATUS:", resp.status_code)
    print("RESP:", resp.text)

    return resp.status_code in (200, 201), resp.text
