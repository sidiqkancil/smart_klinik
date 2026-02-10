from flask import Blueprint, request, jsonify, session
from extensions.db import get_db

save_tindakan_api = Blueprint("save_tindakan_api", __name__)

@save_tindakan_api.route("/api/klinik/tindakan/save", methods=["POST"])
def save_tindakan():
    data = request.json
    user_id = session.get("users_id")
    
    if not user_id:
        return jsonify({"success": False, "msg": "User tidak valid"}), 401

    kunjungan_id = data.get("kunjungan_id")
    tindakan_list = data.get("tindakan", [])

    if not kunjungan_id or not tindakan_list:
        return jsonify({"success": False, "msg": "Data tidak lengkap"}), 400

    conn = get_db()
    cur = conn.cursor()

    try:
        detail_ids = []

        for t in tindakan_list:
            # Ambil tarif utama
            cur.execute("""
                SELECT tarif_tindakan_id, tarif_total
                FROM tarif_tindakan_mst
                WHERE tindakan_id = %s 
                AND kelas_pelayanan_id = %s
                AND cara_bayar_id = %s
                AND status = TRUE
                LIMIT 1
            """, (
                t["id"],
                t["kelas_pelayanan_id"],
                t["cara_bayar_id"]
            ))

            tarif_row = cur.fetchone()
            if not tarif_row:
                raise Exception("Tarif tidak ditemukan di master!")

            tarif_tindakan_id, harga = tarif_row
            qty = t.get("qty", 1)

            # Insert data ke kunjungan_detail
            cur.execute("""
                INSERT INTO kunjungan_detail(
                    kunjungan_id, tindakan_id,
                    ruangan_id, instalasi_id,
                    dokter_id, users_id,
                    cara_bayar_id, penjamin_id,
                    kelas_pelayanan_id,
                    tanggal_tindakan, jumlah, harga
                )
                VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
                RETURNING kunjungan_detail_id
            """, (
                kunjungan_id,
                t["id"],
                t["ruangan_id"],
                t["instalasi_id"],
                t["dokter_id"],
                user_id,
                t["cara_bayar_id"],
                t["penjamin_id"],
                t["kelas_pelayanan_id"],
                t["tanggal"],
                qty,
                harga
            ))

            new_detail_id = cur.fetchone()[0]
            detail_ids.append(new_detail_id)

            # Ambil data komponen tarif
            cur.execute("""
                SELECT tarif_detail_id, komponen_tarif_id, jumlah
                FROM tarif_tindakan_komponen
                WHERE tarif_tindakan_id = %s
            """, (tarif_tindakan_id,))

            komponen_rows = cur.fetchall()

            for kd in komponen_rows:
                tarif_detail_id, komponen_tarif_id, jumlah = kd

                # Insert detail komponen
                cur.execute("""
                    INSERT INTO kunjungan_detail_komponen(
                        kunjungan_detail_id, 
                        tarif_detail_id, komponen_tarif_id,
                        dokter_id, harga, jumlah
                    )
                    VALUES (%s,%s,%s,%s,%s,%s)
                """, (
                    new_detail_id,
                    tarif_detail_id,
                    komponen_tarif_id,
                    t["dokter_id"],
                    jumlah,
                    qty
                ))

        conn.commit()

        return jsonify({
            "success": True,
            "msg": "Tindakan berhasil disimpan",
            "detail_ids": detail_ids
        })

    except Exception as e:
        conn.rollback()
        print("🔥 ERROR SAVE TINDAKAN:", e)
        return jsonify({"success": False, "msg": str(e)}), 500

    finally:
        cur.close()
        conn.close()

        
@save_tindakan_api.route("/api/klinik/tindakan/delete", methods=["POST"])
def delete_tindakan():
    data = request.json
    detail_id = data.get("detail_id")

    if not detail_id:
        return jsonify({"success": False, "msg": "ID tidak valid"}), 400

    conn = get_db()
    cur = conn.cursor()

    try:
        # 🔍 Cek apakah sudah terhubung ke pembayaran
        cur.execute("""
            SELECT pembayaran_kunjungan_id 
            FROM kunjungan_detail
            WHERE kunjungan_detail_id = %s
        """, (detail_id,))
        
        row = cur.fetchone()
        if not row:
            return jsonify({"success": False, "msg": "Tindakan tidak ditemukan"}), 404
        
        if row[0] is not None:
            return jsonify({
                "success": False,
                "msg": "Tindakan sudah dibayar, tidak dapat dihapus!"
            }), 400

        # 🚮 Jika belum dibayar → Hapus
        cur.execute("""
            DELETE FROM kunjungan_detail 
            WHERE kunjungan_detail_id = %s
        """, (detail_id,))
        
        conn.commit()
        return jsonify({"success": True})

    except Exception as e:
        conn.rollback()
        print("🔥 ERROR DELETE:", e)
        return jsonify({"success": False, "msg": str(e)}), 500

    finally:
        cur.close()
        conn.close()

@save_tindakan_api.route("/api/klinik/tindakan/insert", methods=["POST"])
def insert_tindakan_single():
    data = request.json
    user_id = session.get("users_id")

    kunjungan_id = data["kunjungan_id"]
    tindakan_id = data["tindakan_id"]
    qty = data.get("qty", 1)

    ruangan_id = data["ruangan_id"]
    instalasi_id = data["instalasi_id"]
    dokter_id = data["dokter_id"]
    cara_bayar_id = data["cara_bayar_id"]
    penjamin_id = data["penjamin_id"]
    kelas_pelayanan_id = data["kelas_pelayanan_id"]
    tanggal = data["tanggal"]

    conn = get_db()
    cur = conn.cursor()

    try:
        # 1️⃣ Ambil tarif
        cur.execute("""
            SELECT tarif_tindakan_id, tarif_total
            FROM tarif_tindakan_mst
            WHERE tindakan_id = %s
              AND kelas_pelayanan_id = %s
              AND cara_bayar_id = %s
              AND status = TRUE
            LIMIT 1
        """, (tindakan_id, kelas_pelayanan_id, cara_bayar_id))

        tarif = cur.fetchone()
        if not tarif:
            raise Exception("Tarif tidak ditemukan")

        tarif_tindakan_id, harga = tarif

        # 2️⃣ Insert kunjungan_detail
        cur.execute("""
            INSERT INTO kunjungan_detail(
                kunjungan_id, tindakan_id,
                ruangan_id, instalasi_id,
                dokter_id, users_id,
                cara_bayar_id, penjamin_id,
                kelas_pelayanan_id,
                tanggal_tindakan, jumlah, harga
            )
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
            RETURNING kunjungan_detail_id
        """, (
            kunjungan_id, tindakan_id,
            ruangan_id, instalasi_id,
            dokter_id, user_id,
            cara_bayar_id, penjamin_id,
            kelas_pelayanan_id,
            tanggal, qty, harga
        ))

        detail_id = cur.fetchone()[0]

        # 3️⃣ Insert komponen
        cur.execute("""
            SELECT tarif_detail_id, komponen_tarif_id, jumlah
            FROM tarif_tindakan_komponen
            WHERE tarif_tindakan_id = %s
        """, (tarif_tindakan_id,))

        for tarif_detail_id, komponen_tarif_id, jumlah in cur.fetchall():
            cur.execute("""
                INSERT INTO kunjungan_detail_komponen(
                    kunjungan_detail_id,
                    tarif_detail_id, komponen_tarif_id,
                    dokter_id, harga, jumlah
                )
                VALUES (%s,%s,%s,%s,%s,%s)
            """, (
                detail_id,
                tarif_detail_id,
                komponen_tarif_id,
                dokter_id,
                jumlah,
                qty
            ))

        conn.commit()
        return jsonify({"success": True, "detail_id": detail_id})

    except Exception as e:
        conn.rollback()
        return jsonify({"success": False, "msg": str(e)}), 500

@save_tindakan_api.route("/api/klinik/tindakan/update-qty", methods=["PUT"])
def update_qty():
    data = request.json
    detail_id = data["detail_id"]
    qty = data["qty"]

    conn = get_db()
    cur = conn.cursor()

    try:
        # 🔍 CEK STATUS PEMBAYARAN
        cur.execute("""
            SELECT pembayaran_kunjungan_id
            FROM kunjungan_detail
            WHERE kunjungan_detail_id = %s
        """, (detail_id,))

        row = cur.fetchone()
        if not row:
            return jsonify({"success": False, "msg": "Data tindakan tidak ditemukan"}), 404

        if row[0] is not None:
            return jsonify({
                "success": False,
                "msg": "Tindakan sudah dibayar, qty tidak dapat diubah!"
            }), 400

        # 🟢 AMAN → UPDATE
        cur.execute("""
            UPDATE kunjungan_detail
            SET jumlah = %s
            WHERE kunjungan_detail_id = %s
        """, (qty, detail_id))

        cur.execute("""
            UPDATE kunjungan_detail_komponen
            SET jumlah = %s
            WHERE kunjungan_detail_id = %s
        """, (qty, detail_id))

        conn.commit()
        return jsonify({"success": True})

    except Exception as e:
        conn.rollback()
        return jsonify({"success": False, "msg": str(e)}), 500

    finally:
        cur.close()
        conn.close()

