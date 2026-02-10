from flask import Blueprint, jsonify, request, session
from extensions.db import get_db

verifikasi_lab_bp = Blueprint(
    "verifikasi_lab_bp",
    __name__,
    url_prefix="/api/laboratorium"
)

# ==============================
# VERIFIKASI ORDER LAB (FINAL – CLEAN & DOMAIN CORRECT)
# ==============================
@verifikasi_lab_bp.route("/verifikasi_lab", methods=["POST"])
def verifikasi_lab():

    if "users_id" not in session:
        return jsonify({"success": False, "message": "Session tidak valid"}), 401

    data = request.get_json()

    lab_order_id     = data.get("lab_order_id")
    kunjungan_id     = data.get("kunjungan_id")
    pasien_id        = data.get("pasien_id")
    items            = data.get("items", [])
    tanggal_tindakan = data.get("tanggal_verifikasi")

    if not lab_order_id or not kunjungan_id or not pasien_id:
        return jsonify({"success": False, "message": "Data header tidak lengkap"}), 400

    if not items:
        return jsonify({"success": False, "message": "Item pemeriksaan kosong"}), 400

    verified_by    = session["users_id"]
    RUANGAN_LAB_ID = 6  # LAB

    db = get_db()
    cur = db.cursor()

    try:
        db.autocommit = False

        # =================================================
        # LOCK ORDER LAB
        # =================================================
        cur.execute("""
            SELECT status_antrian, dokter_id
            FROM lab_order_trx
            WHERE lab_order_id = %s
            FOR UPDATE
        """, (lab_order_id,))
        row = cur.fetchone()

        if not row:
            raise Exception("Order lab tidak ditemukan")
        if row[0] == "VERIFIED":
            raise Exception("Order lab sudah diverifikasi")

        DOKTER_PENGIRIM_ID = row[1]

        # =================================================
        # DATA KUNJUNGAN
        # =================================================
        cur.execute("""
            SELECT users_id, cara_bayar_id, penjamin_id
            FROM kunjungan_trx
            WHERE kunjungan_id = %s
        """, (kunjungan_id,))
        USERS_ID, CARA_BAYAR_ID, PENJAMIN_ID = cur.fetchone()

        # =================================================
        # DATA PASIEN (JK + TGL LAHIR)
        # =================================================
        cur.execute("""
            SELECT jenis_kelamin, tanggal_lahir
            FROM pasien_mst
            WHERE pasien_id = %s
        """, (pasien_id,))
        jenis_kelamin, tanggal_lahir = cur.fetchone()

        # =================================================
        # HITUNG UMUR (HARI / BULAN / TAHUN)
        # =================================================
        cur.execute("""
            SELECT
                EXTRACT(DAY   FROM AGE(CURRENT_DATE, %s))::INT AS umur_hari,
                EXTRACT(MONTH FROM AGE(CURRENT_DATE, %s))::INT AS umur_bulan,
                EXTRACT(YEAR  FROM AGE(CURRENT_DATE, %s))::INT AS umur_tahun
        """, (tanggal_lahir, tanggal_lahir, tanggal_lahir))
        umur_hari, umur_bulan, umur_tahun = cur.fetchone()

        # =================================================
        # TENTUKAN LAB_USIA_ID (MASTER DULU)
        # =================================================
        cur.execute("""
            SELECT lab_usia_id
            FROM lab_usia_mst
            WHERE status = true
            AND (
                (satuan_umur = 'HARI'  AND %s BETWEEN umur_min AND umur_max)
             OR (satuan_umur = 'BULAN' AND %s BETWEEN umur_min AND umur_max)
             OR (satuan_umur = 'TAHUN' AND %s BETWEEN umur_min AND umur_max)
            )
            LIMIT 1
        """, (umur_hari, umur_bulan, umur_tahun))

        row = cur.fetchone()
        if not row:
            raise Exception("Golongan usia LAB tidak ditemukan")

        lab_usia_id = row[0]

        # =================================================
        # RUANGAN LAB
        # =================================================
        cur.execute("""
            SELECT instalasi_id, kelas_pelayanan_id
            FROM ruangan_mst
            WHERE ruangan_id = %s
        """, (RUANGAN_LAB_ID,))
        INSTALASI_LAB_ID, KELAS_PELAYANAN_LAB_ID = cur.fetchone()

        # =================================================
        # lab_kunjungan_trx
        # =================================================
        cur.execute("""
            INSERT INTO lab_kunjungan_trx
            (lab_order_id, kunjungan_id, pasien_id, verified_by, verified_at)
            VALUES (%s, %s, %s, %s, NOW())
            RETURNING lab_kunjungan_id
        """, (lab_order_id, kunjungan_id, pasien_id, verified_by))
        lab_kunjungan_id = cur.fetchone()[0]

        # =================================================
        # lab_hasil_trx
        # =================================================
        cur.execute("""
            INSERT INTO lab_hasil_trx
            (lab_kunjungan_id, pasien_id, kunjungan_id, users_id, created_at)
            VALUES (%s, %s, %s, %s, NOW())
            RETURNING lab_hasil_id
        """, (lab_kunjungan_id, pasien_id, kunjungan_id, verified_by))
        lab_hasil_id = cur.fetchone()[0]

        # =================================================
        # LOOP PEMERIKSAAN
        # =================================================
        for item in items:
            lab_pemeriksaan_id = item["lab_pemeriksaan_id"]
            tindakan_id        = item["tindakan_id"]
            harga              = item["harga"]

            # -------- lab_kunjungan_detail
            cur.execute("""
                INSERT INTO lab_kunjungan_detail
                (lab_kunjungan_id, lab_pemeriksaan_id, tindakan_id, qty, harga, subtotal)
                VALUES (%s, %s, %s, 1, %s, %s)
                RETURNING lab_kunjungan_detail_id
            """, (
                lab_kunjungan_id,
                lab_pemeriksaan_id,
                tindakan_id,
                harga,
                harga
            ))
            lab_kunjungan_detail_id = cur.fetchone()[0]

            # -------- kunjungan_detail
            cur.execute("""
                INSERT INTO kunjungan_detail
                (
                    kunjungan_id,
                    ruangan_id,
                    instalasi_id,
                    tindakan_id,
                    dokter_id,
                    users_id,
                    cara_bayar_id,
                    penjamin_id,
                    kelas_pelayanan_id,
                    tanggal_tindakan,
                    jumlah,
                    harga,
                    subtotal,
                    lab_kunjungan_detail_id,
                    created_at
                )
                VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,1,%s,%s,%s,NOW())
                RETURNING kunjungan_detail_id
            """, (
                kunjungan_id,
                RUANGAN_LAB_ID,
                INSTALASI_LAB_ID,
                tindakan_id,
                DOKTER_PENGIRIM_ID,
                USERS_ID,
                CARA_BAYAR_ID,
                PENJAMIN_ID,
                KELAS_PELAYANAN_LAB_ID,
                tanggal_tindakan,
                harga,
                harga,
                lab_kunjungan_detail_id
            ))
            kunjungan_detail_id = cur.fetchone()[0]

            # =================================================
            # TEMPLATE HASIL LAB (MASTER USIA SUDAH FIX)
            # =================================================
            cur.execute("""
                SELECT
                    d.lab_pemeriksaan_detail_id,
                    s.simbol_satuan,
                    r.nilai_min,
                    r.nilai_max
                FROM lab_pemeriksaan_detail_mst d
                LEFT JOIN lab_satuan_hasil_mst s
                    ON s.lab_satuan_hasil_id = d.lab_satuan_hasil_id
                LEFT JOIN lab_nilai_rujukan_mst r
                    ON r.lab_pemeriksaan_detail_id = d.lab_pemeriksaan_detail_id
                   AND r.jenis_kelamin = %s
                   AND r.lab_usia_id   = %s
                WHERE d.lab_pemeriksaan_id = %s
                  AND d.status = true
                ORDER BY d.urutan_tampil
            """, (
                jenis_kelamin,
                lab_usia_id,
                lab_pemeriksaan_id
            ))

            for detail_id, satuan, nilai_min, nilai_max in cur.fetchall():
                cur.execute("""
                    INSERT INTO lab_hasil_detail
                    (
                        lab_hasil_id,
                        lab_kunjungan_detail_id,
                        lab_pemeriksaan_detail_id,
                        satuan_hasil,
                        nilai_normal_min,
                        nilai_normal_max,
                        nilai_hasil,
                        flag,
                        users_id,
                        created_at
                    )
                    VALUES (%s,%s,%s,%s,%s,%s,NULL,NULL,%s,NOW())
                """, (
                    lab_hasil_id,
                    lab_kunjungan_detail_id,
                    detail_id,
                    satuan,
                    nilai_min,
                    nilai_max,
                    verified_by
                ))

        # =================================================
        # UPDATE STATUS ORDER
        # =================================================
        cur.execute("""
            UPDATE lab_order_trx
            SET status_antrian = 'VERIFIED',
            lab_kunjungan_id  = %s
            WHERE lab_order_id = %s
        """, (lab_kunjungan_id,lab_order_id,))

        db.commit()

        return jsonify({
            "success": True,
            "message": "Verifikasi lab + hasil berhasil",
            "lab_kunjungan_id": lab_kunjungan_id,
            "lab_hasil_id": lab_hasil_id
        })

    except Exception as e:
        db.rollback()
        return jsonify({"success": False, "message": str(e)}), 500

    finally:
        cur.close()

@verifikasi_lab_bp.route("/hasil_lab/<int:lab_order_id>", methods=["GET"])
def get_hasil_lab(lab_order_id):

    db = get_db()
    cur = db.cursor()

    try:
        # ambil lab_kunjungan_id (hanya VERIFIED)
        cur.execute("""
            SELECT lab_kunjungan_id
            FROM lab_order_trx
            WHERE lab_order_id = %s
              AND status_antrian = 'VERIFIED'
        """, (lab_order_id,))
        row = cur.fetchone()

        if not row:
            return jsonify({
                "success": False,
                "message": "Hasil lab belum tersedia"
            }), 404

        lab_kunjungan_id = row[0]

        # ambil lab_hasil_id
        cur.execute("""
            SELECT lab_hasil_id
            FROM lab_hasil_trx
            WHERE lab_kunjungan_id = %s
        """, (lab_kunjungan_id,))
        hasil_row = cur.fetchone()

        if not hasil_row:
            return jsonify({
                "success": False,
                "message": "Data hasil lab tidak ditemukan"
            }), 404

        lab_hasil_id = hasil_row[0]

        # DETAIL HASIL (LEVEL PALING DALAM)
        cur.execute("""
            SELECT
                jp.nama_jenis,
                p.lab_pemeriksaan_id,
                p.nama_pemeriksaan,
                pd.lab_pemeriksaan_detail_id,
                pd.nama_detail,
                p.tindakan_id,
                d.nilai_hasil,
                d.satuan_hasil,
                d.nilai_normal_min,
                d.nilai_normal_max,
                d.flag
            FROM lab_hasil_detail d
            JOIN lab_pemeriksaan_detail_mst pd
                ON pd.lab_pemeriksaan_detail_id = d.lab_pemeriksaan_detail_id
            JOIN lab_pemeriksaan_mst p
                ON p.lab_pemeriksaan_id = pd.lab_pemeriksaan_id
            JOIN lab_jenis_pemeriksaan_mst jp
                ON jp.lab_jenis_pemeriksaan_id = p.lab_jenis_pemeriksaan_id
            WHERE d.lab_hasil_id = %s
            ORDER BY
                jp.nama_jenis,
                p.urutan_tampil,
                pd.urutan_tampil
        """, (lab_hasil_id,))

        hasil = []
        for r in cur.fetchall():
            hasil.append({
                "jenis_pemeriksaan": r[0],
                "lab_pemeriksaan_id": r[1],
                "pemeriksaan": r[2],
                "lab_pemeriksaan_detail_id": r[3],
                "detail_pemeriksaan": r[4],   # ⬅️ INI YANG TADI KURANG
                "tindakan_id": r[5],
                "nilai": r[6],
                "satuan": r[7],
                "rujukan": f"{r[8]} - {r[9]}",
                "flag": r[10]
            })

        return jsonify({
            "success": True,
            "data": hasil
        })

    finally:
        cur.close()

@verifikasi_lab_bp.route("/hasil_lab/header/<int:lab_order_id>", methods=["GET"])
def get_hasil_lab_header(lab_order_id):

    db = get_db()
    cur = db.cursor()

    try:
        cur.execute("""
            SELECT
                lh.lab_hasil_id,

                -- ================= PASIEN =================
                p.no_rm,
                p.nama_lengkap,
                p.jenis_kelamin,
                to_char(p.tanggal_lahir, 'YYYY-MM-DD') AS tanggal_lahir,

                -- ================= KUNJUNGAN =================
                k.umur,
                to_char(k.tanggal_kunjungan, 'YYYY-MM-DD HH24:MI') AS tanggal_kunjungan,
                k.nomor_kunjungan,

                -- ================= LAB =================
                lo.nomor_order_lab,
                r.ruangan_nama,

                TRIM(
                    COALESCE(d.gelar_depan || ' ', '') ||
                    d.nama_dokter ||
                    COALESCE(' ' || d.gelar_belakang, '')
                ) AS dokter,

                to_char(lo.tanggal_order, 'YYYY-MM-DD HH24:MI') AS tanggal_permintaan,
                to_char(lk.verified_at, 'YYYY-MM-DD HH24:MI')   AS tanggal_pemeriksaan

            FROM lab_order_trx lo
            JOIN kunjungan_trx k
                ON k.kunjungan_id = lo.kunjungan_id
            JOIN pasien_mst p
                ON p.pasien_id = k.pasien_id
            LEFT JOIN dokter_mst d
                ON d.dokter_id = lo.dokter_id
            JOIN ruangan_mst r
                ON r.ruangan_id = k.ruangan_id
            LEFT JOIN lab_kunjungan_trx lk
                ON lk.lab_order_id = lo.lab_order_id
            LEFT JOIN lab_hasil_trx lh
                ON lh.lab_kunjungan_id = lk.lab_kunjungan_id
            WHERE lo.lab_order_id = %s
        """, (lab_order_id,))

        row = cur.fetchone()
        if not row:
            return jsonify({
                "success": False,
                "message": "Data tidak ditemukan"
            }), 404

        return jsonify({
            "success": True,
            "data": {
                "lab_hasil_id": row[0],

                # PASIEN
                "no_rm": row[1],
                "nama": row[2],
                "jenis_kelamin": row[3],
                "tanggal_lahir": row[4],

                # KUNJUNGAN
                "umur": row[5],
                "tanggal_kunjungan": row[6],
                "no_kunjungan": row[7],

                # LAB
                "no_permintaan": row[8],
                "ruangan": row[9],
                "dokter": row[10],
                "tanggal_permintaan": row[11],
                "tanggal_pemeriksaan": row[12]
            }
        })

    finally:
        cur.close()



@verifikasi_lab_bp.route("/hasil_lab/update", methods=["POST"])
def update_hasil_lab():
    # ==========================
    # VALIDASI SESSION
    # ==========================
    if "users_id" not in session:
        return jsonify({
            "success": False,
            "message": "Session tidak valid"
        }), 401

    data = request.get_json()

    lab_hasil_id = data.get("lab_hasil_id")
    items = data.get("items", [])

    # ==========================
    # VALIDASI PAYLOAD
    # ==========================
    if not lab_hasil_id:
        return jsonify({
            "success": False,
            "message": "lab_hasil_id wajib"
        }), 400

    if not items or not isinstance(items, list):
        return jsonify({
            "success": False,
            "message": "Item kosong"
        }), 400

    user_id = session["users_id"]

    db = get_db()
    cur = db.cursor()

    try:
        # ==========================
        # UPDATE DETAIL HASIL LAB
        # ==========================
        for item in items:

            lab_pemeriksaan_detail_id = item.get("lab_pemeriksaan_detail_id")

            if not lab_pemeriksaan_detail_id:
                raise Exception("lab_pemeriksaan_detail_id wajib")

            cur.execute("""
                UPDATE lab_hasil_detail
                SET
                    nilai_hasil = %s,
                    flag        = %s,
                    users_id    = %s,
                    updated_at  = NOW()
                WHERE lab_hasil_id = %s
                  AND lab_pemeriksaan_detail_id = %s
            """, (
                item.get("nilai_hasil"),
                item.get("flag"),
                user_id,
                lab_hasil_id,
                lab_pemeriksaan_detail_id
            ))

        db.commit()

        return jsonify({
            "success": True,
            "message": "Hasil lab berhasil disimpan"
        })

    except Exception as e:
        db.rollback()
        return jsonify({
            "success": False,
            "message": str(e)
        }), 500

    finally:
        cur.close()
