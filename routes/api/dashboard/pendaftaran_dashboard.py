from flask import Blueprint, jsonify, session
from extensions.db import get_db

dashboard_pendaftaran_api = Blueprint(
    "dashboard_pendaftaran_api",
    __name__,
    url_prefix="/api/dashboard/pendaftaran"
)

@dashboard_pendaftaran_api.route("", methods=["GET"])
def dashboard_pendaftaran():
    if "role_id" not in session:
        return jsonify({"error": "unauthorized"}), 401

    conn = get_db()
    cur = conn.cursor()

    # TOTAL PENDAFTARAN (30 HARI)
    cur.execute("""
        SELECT COUNT(*)
        FROM kunjungan_trx
        WHERE created_at >= NOW() - INTERVAL '30 days'
          AND batal_periksa_id IS NULL
    """)
    total = cur.fetchone()[0]

    # PASIEN BARU
    cur.execute("""
        SELECT COUNT(*)
        FROM kunjungan_trx
        WHERE status_pengunjung = 'PASIEN BARU'
          AND created_at >= NOW() - INTERVAL '30 days'
          AND batal_periksa_id IS NULL
    """)
    baru = cur.fetchone()[0]

    # PASIEN LAMA
    cur.execute("""
        SELECT COUNT(*)
        FROM kunjungan_trx
        WHERE status_pengunjung = 'PASIEN LAMA'
          AND created_at >= NOW() - INTERVAL '30 days'
          AND batal_periksa_id IS NULL
    """)
    lama = cur.fetchone()[0]

    # TREND HARIAN
    cur.execute("""
        SELECT DATE(created_at), COUNT(*)
        FROM kunjungan_trx
        WHERE created_at >= NOW() - INTERVAL '30 days'
          AND batal_periksa_id IS NULL
        GROUP BY DATE(created_at)
        ORDER BY DATE(created_at)
    """)
    trend_rows = cur.fetchall()

    cur.close()
    conn.close()

    return jsonify({
        "summary": {
            "total": total,
            "baru": baru,
            "lama": lama
        },
        "trend": [
            {"tanggal": str(r[0]), "total": r[1]}
            for r in trend_rows
        ]
    })

@dashboard_pendaftaran_api.route("/daerah", methods=["GET"])
def dashboard_pendaftaran_daerah():
    if "role_id" not in session:
        return jsonify({"error": "unauthorized"}), 401

    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT
            km.nama_kelurahan,
            COUNT(*) AS total
        FROM kunjungan_trx kt
		join pasien_mst pm on pm.pasien_id =kt.pasien_id
		join kelurahan_mst km on km.kelurahan_id  = pm.kelurahan_id
        WHERE kt.created_at >= NOW() - INTERVAL '30 days'
          AND batal_periksa_id IS NULL
        GROUP BY km.kelurahan_id, km.nama_kelurahan
        ORDER BY total DESC
        LIMIT 10
    """)

    rows = cur.fetchall()
    cur.close()
    conn.close()

    return jsonify({
        "labels": [r[0] for r in rows],
        "values": [r[1] for r in rows]
    })

@dashboard_pendaftaran_api.route("penjamin", methods=["GET"])
def dashboard_pendaftaran_penjamin():
    if "role_id" not in session:
        return jsonify({"error": "unauthorized"}), 401

    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT
            cm.cara_bayar_nama,
            COUNT(*) AS total
        FROM kunjungan_trx kt
		join cara_bayar_mst cm on cm.cara_bayar_id = kt.cara_bayar_id
        WHERE kt.created_at >= NOW() - INTERVAL '30 days'
          AND batal_periksa_id IS NULL
        GROUP BY cm.cara_bayar_id, cm.cara_bayar_nama
        ORDER BY total DESC
    """)

    rows = cur.fetchall()
    cur.close()
    conn.close()

    return jsonify({
        "labels": [r[0] for r in rows],
        "values": [r[1] for r in rows]
    })
