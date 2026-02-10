from flask import Blueprint, jsonify, request, session
from extensions.db import get_db

orderlab_api = Blueprint(
    "orderlab_api",
    __name__,
    url_prefix="/api/laboratorium/orderlab"
)

# ==============================
# LIST ORDER LAB (HEADER)
# ==============================
@orderlab_api.route("/list", methods=["GET"])
def get_orderlab_list():

    if "role_id" not in session:
        return jsonify({"success": True, "count": 0, "data": []})

    db = get_db()
    cur = db.cursor()

    start_date = request.args.get("start_date")
    end_date   = request.args.get("end_date")
    status     = request.args.get("status")
    search     = request.args.get("search")

    query = """
        SELECT
            l.lab_order_id,                -- 0
            k.kunjungan_id,                -- 1 🔥 penting
            l.pasien_id,                   -- 2 🔥 WAJIB (untuk verifikasi)
            TO_CHAR(l.tanggal_order, 'YYYY-MM-DD HH24:MI') AS tanggal, -- 3
            k.nomor_kunjungan,             -- 4
            p.no_rm,                       -- 5
            TRIM(p.nama_lengkap) AS nama_pasien, -- 6
            TRIM(
                COALESCE(d.gelar_depan || ' ', '') ||
                d.nama_dokter ||
                COALESCE(' ' || d.gelar_belakang, '')
            ) AS dokter,                   -- 7
            r.ruangan_nama,                -- 8
            l.nomor_order_lab,             -- 9
            l.no_antrian,                  -- 10
            l.status_antrian               -- 11
        FROM lab_order_trx l
        JOIN pasien_mst p
            ON p.pasien_id = l.pasien_id
        JOIN dokter_mst d
            ON d.dokter_id = l.dokter_id
        JOIN kunjungan_trx k
            ON k.kunjungan_id = l.kunjungan_id
        JOIN ruangan_mst r
            ON r.ruangan_id = l.ruangan_asal_id
        WHERE 1=1
    """

    params = []

    # ================= FILTER =================
    if start_date and end_date:
        query += " AND DATE(l.tanggal_order) BETWEEN %s AND %s"
        params.extend([start_date, end_date])

    if status:
        query += " AND l.status_antrian = %s"
        params.append(status)

    if search:
        like = f"%{search}%"
        query += " AND (p.no_rm ILIKE %s OR p.nama_lengkap ILIKE %s)"
        params.extend([like, like])

    query += """
        ORDER BY
            l.no_antrian ASC,
            l.tanggal_order DESC
    """

    cur.execute(query, tuple(params))
    rows = cur.fetchall()
    cur.close()

    data = [
        {
            "lab_order_id": r[0],
            "kunjungan_id": r[1],
            "pasien_id": r[2],              # 🔥 dipakai openVerifikasiLab
            "tanggal": r[3],
            "no_kunjungan": r[4],
            "no_rm": r[5],
            "nama_pasien": r[6].strip() if r[6] else None,
            "dokter": r[7],
            "ruangan": r[8],
            "nomor_order_lab": r[9],
            "no_antrian": r[10],
            "status": r[11]
        }
        for r in rows
    ]

    return jsonify({
        "success": True,
        "count": len(data),
        "data": data
    })


# ==============================
# DETAIL ORDER LAB (UNTUK VERIFIKASI)
# ==============================
@orderlab_api.route("/detail", methods=["GET"])
def get_orderlab_detail():

    if "role_id" not in session:
        return jsonify({"success": False, "data": []})

    lab_order_id = request.args.get("lab_order_id")

    if not lab_order_id:
        return jsonify({"success": False, "data": []})

    db = get_db()
    cur = db.cursor()

    query = """
        SELECT
            d.lab_order_detail_id,   -- 0
            d.lab_order_id,          -- 1
            d.pemeriksaan_lab_id     -- 2 🔥 KUNCI CHECKBOX
        FROM lab_order_detail d
        WHERE d.lab_order_id = %s
    """

    cur.execute(query, (lab_order_id,))
    rows = cur.fetchall()
    cur.close()

    data = [
        {
            "lab_order_detail_id": r[0],
            "lab_order_id": r[1],
            "pemeriksaan_lab_id": r[2]
        }
        for r in rows
    ]

    return jsonify({
        "success": True,
        "data": data
    })

