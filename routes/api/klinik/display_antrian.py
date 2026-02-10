from flask import Blueprint, jsonify, request
from extensions.db import get_db

display_antrian_api = Blueprint("display_antrian_api", __name__)

# ============================
# GET ANTRIAN DIPANGGIL (DISPLAY TV)
# ============================
@display_antrian_api.route("/api/klinik/display/antrian", methods=["GET"])
def get_antrian_dipanggil():
    ruangan_id = request.args.get("ruangan", "")

    conn = get_db()
    cur = conn.cursor()

    query = """
        SELECT 
            k.nomor_antrian,
            p.nama_lengkap,
            p.no_rm,
            r.ruangan_nama,
            TRIM(COALESCE(d.gelar_depan || ' ', '') || d.nama_dokter || COALESCE(' ' || d.gelar_belakang, '')) AS nama_dokter,
            k.updated_at,
            k.status_antrian
        FROM kunjungan_trx k
        JOIN pasien_mst p ON p.pasien_id = k.pasien_id
        JOIN ruangan_mst r ON r.ruangan_id = k.ruangan_id
        JOIN dokter_mst d ON d.dokter_id = k.dokter_id
        WHERE k.status_antrian = 'DIPANGGIL'
    """

    params = []
    if ruangan_id:
        query += " AND k.ruangan_id = %s"
        params.append(ruangan_id)

    query += " ORDER BY k.updated_at DESC LIMIT 1"

    cur.execute(query, tuple(params))
    row = cur.fetchone()

    cur.close()
    conn.close()

    if row:
        return jsonify({
            "success": True,
            "nomor_antrian": row[0],
            "nama": row[1],
            "no_rm": row[2],
            "ruangan": row[3],
            "nama_dokter": row[4],
            "last_call_at": str(row[5]),  # 🔥 INI DIGUNAKAN JS UNTUK DETEKSI RECALL
            "status": row[6]             # 🔥 WAJIB agar JS tahu ini ‘DIPANGGIL’
        })

    return jsonify({"success": False})


# ==================================
# GET LIST ANTRIAN YANG MENUNGGU
# ==================================
@display_antrian_api.route("/api/klinik/display/antrian/list", methods=["GET"])
def get_list_antrian():
    ruangan_id = request.args.get("ruangan", "")

    conn = get_db()
    cur = conn.cursor()

    query = """
        SELECT 
            k.nomor_antrian,
            p.nama_lengkap,
            k.status_antrian,
            r.ruangan_nama,
            p.no_rm,
            k.tanggal_kunjungan
        FROM kunjungan_trx k
        JOIN pasien_mst p ON p.pasien_id = k.pasien_id
        JOIN ruangan_mst r ON r.ruangan_id = k.ruangan_id
        WHERE k.status_antrian <> 'SELESAI'
        AND DATE(k.tanggal_kunjungan) = CURRENT_DATE
    """

    params = []
    if ruangan_id:
        query += " AND k.ruangan_id = %s"
        params.append(ruangan_id)

    query += " ORDER BY k.nomor_antrian ASC"

    cur.execute(query, tuple(params))
    rows = cur.fetchall()

    cur.close()
    conn.close()

    return jsonify([
        {
            "nomor_antrian": r[0],
            "nama": r[1],
            "status": r[2],
            "ruangan": r[3],
            "no_rm": r[4],
            "tanggal": str(r[5])
        }
        for r in rows
    ])
