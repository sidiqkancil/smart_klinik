import requests
from routes.api.satu_sehat.oauth_satusehat import get_headers, get_satusehat_config

def create_encounter_payload(patient_id, patient_name, practitioner_id, practitioner_name,
                             location_id, location_name, org_id, registration_id, encounter_time):
    return {
        "resourceType": "Encounter",

        "identifier": [
            {
                "system": f"http://sys-ids.kemkes.go.id/encounter/{org_id}",
                "value": registration_id
            }
        ],

        "status": "arrived",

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
                                "code": "ATND",
                                "display": "attender"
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
            "start": encounter_time
        },

        "location": [
            {
                "location": {
                    "reference": f"Location/{location_id}",
                    "display": location_name
                },
                "period": {
                    "start": encounter_time
                },
                "extension": [
                    {
                        "url": "https://fhir.kemkes.go.id/r4/StructureDefinition/ServiceClass",
                        "extension": [
                            {
                                "url": "value",
                                "valueCodeableConcept": {
                                    "coding": [
                                        {
                                            "system": "http://terminology.kemkes.go.id/CodeSystem/locationServiceClass-Outpatient",
                                            "code": "reguler",
                                            "display": "Kelas Reguler"
                                        }
                                    ]
                                }
                            },
                            {
                                "url": "upgradeClassIndicator",
                                "valueCodeableConcept": {
                                    "coding": [
                                        {
                                            "system": "http://terminology.kemkes.go.id/CodeSystem/locationUpgradeClass",
                                            "code": "kelas-tetap",
                                            "display": "Kelas Tetap Perawatan"
                                        }
                                    ]
                                }
                            }
                        ]
                    }
                ]
            }
        ],

        "statusHistory": [
            {
                "status": "arrived",
                "period": {
                    "start": encounter_time
                }
            }
        ],

        "serviceProvider": {
            "reference": f"Organization/{org_id}"
        }
    }


def post_encounter_to_satusehat(payload):
    cfg = get_satusehat_config()
    url = f"{cfg['fhir_base_url']}/Encounter"

    headers = get_headers()
    res = requests.post(url, json=payload, headers=headers)

    print("=== DEBUG ENCOUNTER ===")
    print("URL:", url)
    print("STATUS:", res.status_code)
    print("RESP:", res.text)

    if res.status_code not in (200, 201):
        return None

    return res.json().get("id")

from datetime import datetime, timezone

def create_encounter_inprogress_payload(
    encounter_id,
    practitioner_id, practitioner_name,
    location_id, location_name,
    inprogress_time=None
):
    if not inprogress_time:
        inprogress_time = datetime.now(timezone.utc).isoformat()

    return {
        "resourceType": "Encounter",
        "id": encounter_id,
        "status": "in-progress",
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
        "location": [
            {
                "location": {
                    "reference": f"Location/{location_id}",
                    "display": location_name
                },
                "period": {
                    "start": inprogress_time
                }
            }
        ]
    }


def patch_encounter_to_satusehat(encounter_id, payload):
    cfg = get_satusehat_config()
    url = f"{cfg['fhir_base_url']}/Encounter/{encounter_id}"

    headers = get_headers()
    headers["Content-Type"] = "application/fhir+json"

    res = requests.patch(url, json=payload, headers=headers)

    print("=== DEBUG PATCH ENCOUNTER ===")
    print("URL:", url)
    print("STATUS:", res.status_code)
    print("RESP:", res.text)

    if res.status_code not in (200, 201):
        return False, res.text

    return True, res.json()
