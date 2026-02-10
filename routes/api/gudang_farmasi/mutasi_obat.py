from flask import Blueprint, jsonify, request, session
from extensions.db import get_db
from datetime import datetime

mutasi_obat_api = Blueprint(
    "mutasi_obat_api",
    __name__,
    url_prefix="/api/gudang_farmasi/mutasi_obat"
)

# ===============================
# GET RUANGAN TUJUAN
# ===============================
@mutasi_obat_api.route("/ruangan")
def list_ruangan():
    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT ruangan_id, ruangan_nama
        FROM ruangan_mst
        WHERE status = TRUE --AND ruangan_id <> 5
        ORDER BY ruangan_nama
    """)

    rows = cur.fetchall()
    cur.close()
    conn.close()

    return jsonify([{"id": r[0], "text": r[1]} for r in rows])


# ===============================
# SEARCH OBAT DENGAN STOK GUDANG
# ===============================
@mutasi_obat_api.route("/obat/search")
def search_obat():
    q = request.args.get("q", "")
    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT 
            o.obat_id,
            o.kode_obat,
            o.nama_obat,
            COALESCE(SUM(s.qty_sisa), 0) AS stok
        FROM obat_mst o
        LEFT JOIN obat_batch_stok s
            ON o.obat_id = s.obat_id
           AND s.ruangan_id = 4
           AND s.qty_sisa > 0
        WHERE o.status = TRUE
          AND (o.kode_obat ILIKE %s OR o.nama_obat ILIKE %s)
        GROUP BY o.obat_id, o.kode_obat, o.nama_obat
        ORDER BY o.nama_obat
        LIMIT 30
    """, (f"%{q}%", f"%{q}%"))

    rows = cur.fetchall()
    cur.close()
    conn.close()

    return jsonify([
        {"id": r[0], "kode": r[1], "nama": r[2], "stok": r[3]}
        for r in rows
    ])


@mutasi_obat_api.route("/save", methods=["POST"])
def save_mutasi():
    conn = get_db()
    cur = conn.cursor()

    try:
        data = request.json
        user_id = session.get("users_id")
        if not user_id:
            return jsonify({
                "status": "error",
                "message": "Session user tidak ditemukan"
            }), 401

        ruangan_asal = 4  # Gudang
        ruangan_tujuan = int(data["ruangan_id"])
        tanggal_mutasi = datetime.strptime(
            data["tanggal_mutasi"], "%Y-%m-%dT%H:%M"
        )

        # ===============================
        # HEADER MUTASI
        # ===============================
        cur.execute("""
            INSERT INTO obat_mutasi_trx
                (tanggal_mutasi,
                 ruangan_asal_id,
                 ruangan_tujuan_id,
                 users_id,
                 keterangan,
                 status)
            VALUES (%s, %s, %s, %s, %s, TRUE)
            RETURNING mutasi_id
        """, (
            tanggal_mutasi,
            ruangan_asal,
            ruangan_tujuan,
            user_id,
            data.get("keterangan", "")
        ))

        mutasi_id = cur.fetchone()[0]
        print("=== MULAI MUTASI === mutasi_id:", mutasi_id)

        # ===============================
        # DETAIL MUTASI (SUMMARY PER OBAT)
        # ===============================
        for d in data["detail"]:
            obat_id = int(d["obat_id"])
            qty_total = int(d["qty_keluar"])

            if qty_total <= 0:
                continue

            print(f">> Mutasi obat_id={obat_id}, qty_total={qty_total}")

            # ❗ TIDAK AMBIL BATCH
            # ❗ TIDAK LOOP FIFO
            # ❗ TRIGGER DATABASE YANG URUS SEMUA
            cur.execute("""
                INSERT INTO obat_mutasi_detail
                    (mutasi_id, obat_id, qty_mutasi, status)
                VALUES (%s, %s, %s, TRUE)
            """, (
                mutasi_id,
                obat_id,
                qty_total
            ))

        conn.commit()
        print("=== SELESAI MUTASI === mutasi_id:", mutasi_id)

        return jsonify({
            "status": "success",
            "mutasi_id": mutasi_id
        })

    except Exception as e:
        conn.rollback()
        print("❌ ERROR MUTASI:", e)
        return jsonify({
            "status": "error",
            "message": str(e)
        }), 500

    finally:
        cur.close()
        conn.close()


# ===============================
# LIST MUTASI OBAT
# ===============================
@mutasi_obat_api.route("/list")
def list_mutasi():
    conn = get_db()
    cur = conn.cursor()

    start = request.args.get("start")
    end = request.args.get("end")
    search = request.args.get("search", "")

    where = ["m.status = TRUE"]
    params = []

    if start:
        where.append("DATE(m.tanggal_mutasi) >= %s")
        params.append(start)

    if end:
        where.append("DATE(m.tanggal_mutasi) <= %s")
        params.append(end)

    if search:
        where.append("""
            (
                ra.ruangan_nama ILIKE %s OR
                rt.ruangan_nama ILIKE %s OR
                u.username ILIKE %s
            )
        """)
        params.extend([f"%{search}%", f"%{search}%", f"%{search}%"])

    where_sql = " AND ".join(where)

    cur.execute(f"""
        SELECT
            m.mutasi_id,
            m.tanggal_mutasi,
            ra.ruangan_nama AS ruangan_asal,
            rt.ruangan_nama AS ruangan_tujuan,
            u.username
        FROM obat_mutasi_trx m
        JOIN ruangan_mst ra ON ra.ruangan_id = m.ruangan_asal_id
        JOIN ruangan_mst rt ON rt.ruangan_id = m.ruangan_tujuan_id
        JOIN users_mst u ON u.users_id = m.users_id
        WHERE {where_sql}
        ORDER BY m.tanggal_mutasi DESC
    """, params)

    rows = cur.fetchall()
    cur.close()
    conn.close()

    return jsonify([
        {
            "id": r[0],
            "tanggal": r[1].strftime("%d-%m-%Y %H:%M"),
            "ruangan_asal": r[2],
            "ruangan_tujuan": r[3],
            "user": r[4]
        }
        for r in rows
    ])

