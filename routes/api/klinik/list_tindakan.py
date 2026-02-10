from flask import Blueprint, request, jsonify
from extensions.db import get_db

list_tindakan_api = Blueprint("list_tindakan_api", __name__)

@list_tindakan_api.route("/api/klinik/tindakan/list", methods=["GET"])
def list_tindakan():
    kunjungan_id = request.args.get("kunjungan_id")

    if not kunjungan_id:
        return jsonify({"success": False, "msg": "kunjungan_id is required"}), 400

    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT 
            kd.kunjungan_detail_id,
            kd.tanggal_tindakan,
            tm.tindakan_nama,
            TRIM(COALESCE(dm.gelar_depan || ' ', '') || dm.nama_dokter || COALESCE(' ' || dm.gelar_belakang, '')) AS nama_dokter,
            kd.jumlah AS qty,
            kd.harga,
            kd.subtotal
        FROM kunjungan_detail kd
        JOIN tindakan_mst tm ON tm.tindakan_id = kd.tindakan_id
        LEFT JOIN dokter_mst dm ON dm.dokter_id = kd.dokter_id
        WHERE kd.kunjungan_id = %s and kelas_pelayanan_id  = '6'
        ORDER BY kd.kunjungan_detail_id ASC
    """, (kunjungan_id,))

    rows = cur.fetchall()
    cur.close()
    conn.close()

    data = []
    for row in rows:
        data.append({
            "detail_id": row[0],
            "tanggal": row[1].strftime("%Y-%m-%d %H:%M:%S") if row[1] else None,
            "nama_tindakan": row[2],
            "dokter": row[3],
            "qty": row[4],
            "harga": float(row[5]) if row[5] else 0,
            "subtotal": float(row[6]) if row[6] else 0
        })

    return jsonify({"success": True, "data": data})

@list_tindakan_api.route("/api/klinik/tindakan/delete", methods=["DELETE"])
def delete_tindakan():
    detail_id = request.args.get("detail_id")

    if not detail_id:
        return jsonify({"success": False, "msg": "detail_id required"}), 400

    conn = get_db()
    cur = conn.cursor()

    try:
        # Cek apakah sudah ada pembayaran
        cur.execute("""
            SELECT pembayaran_kunjungan_id 
            FROM kunjungan_detail 
            WHERE kunjungan_detail_id = %s
        """, (detail_id,))
        
        result = cur.fetchone()

        if not result:
            return jsonify({"success": False, "msg": "Data tidak ditemukan"}), 404

        pembayaran_id = result[0]

        if pembayaran_id is not None:
            return jsonify({
                "success": False,
                "msg": "Tindakan sudah dibayar, tidak bisa dihapus!"
            }), 403
        
        # Jika belum dibayar → boleh hapus
        cur.execute("DELETE FROM kunjungan_detail WHERE kunjungan_detail_id = %s", (detail_id,))
        conn.commit()

        return jsonify({"success": True, "msg": "Berhasil hapus tindakan"})

    except Exception as e:
        conn.rollback()
        print("[DELETE ERROR]:", e)
        return jsonify({"success": False, "msg": "Gagal hapus tindakan"}), 500
    finally:
        cur.close()
        conn.close()
