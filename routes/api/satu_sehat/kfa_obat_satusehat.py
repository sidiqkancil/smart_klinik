# ==========================================================
# routes/api/satu_sehat/kfa_obat_satusehat.py
# LOOKUP KFA OBAT KE SATUSEHAT (MASTER DATA)
# ==========================================================

import requests

from routes.api.satu_sehat.oauth_satusehat import (
    get_headers,
    get_satusehat_config
)

# ==========================================================
# CONFIG
# ==========================================================
KFA_BASE_PATH = "/kfa/products"


# ==========================================================
# HELPER: CALL KFA API
# ==========================================================
def call_kfa_api(params: dict):
    cfg = get_satusehat_config()

    # ambil dari fhir_base_url
    # contoh: https://api-satusehat-stg.dto.kemkes.go.id/fhir-r4/v1
    fhir_base = cfg["fhir_base_url"]

    # potong /fhir-r4/v1
    base_domain = fhir_base.replace("/fhir-r4/v1", "")

    url = f"{base_domain}{KFA_BASE_PATH}"
    headers = get_headers()

    resp = requests.get(url, headers=headers, params=params)

    print("=== CALL KFA API ===")
    print("URL    :", url)
    print("PARAMS :", params)
    print("STATUS :", resp.status_code)
    print("RESP   :", resp.text)

    if resp.status_code != 200:
        return False, None

    return True, resp.json()


# ==========================================================
# MAIN FUNCTION
# DIPANGGIL DARI medication_satusehat.py
# ==========================================================
def lookup_kfa_obat(
    nama_obat: str,
    kekuatan: str = None,
    bentuk: str = None
):
    """
    Cari KFA obat berdasarkan:
    - nama_obat (WAJIB)
    - kekuatan (OPSIONAL, tapi disarankan)
    - bentuk (Tablet, Kapsul, Sirup, dll)

    Return:
    - (True, data_kfa)
    - (False, reason)
    """

    if not nama_obat:
        return False, "Nama obat kosong"

    # ======================================================
    # BUILD QUERY PARAM
    # ======================================================
    keyword = nama_obat

    if kekuatan:
        keyword = f"{keyword} {kekuatan}"

    params = {
        "page": 1,
        "limit": 10,
        "product_template_name": keyword
    }

    ok, result = call_kfa_api(params)

    if not ok or not result:
        return False, "Gagal query KFA"

    items = result.get("items", {}).get("data", [])

    if not items:
        return False, "KFA tidak ditemukan"

    # ======================================================
    # FILTER DATA PALING MASUK AKAL
    # ======================================================
    for item in items:
        if not item.get("active"):
            continue

        kfa_code = item.get("kfa_code")
        product_name = item.get("product_template_name")
        uom_name = item.get("uom_name")

        if not kfa_code:
            continue

        # Optional filter bentuk
        if bentuk and uom_name:
            if bentuk.lower() not in uom_name.lower():
                continue

        return True, {
            "kfa_code": kfa_code,
            "product_name": product_name,
            "uom_name": uom_name
        }

    return False, "KFA tidak ada yang aktif / cocok"
