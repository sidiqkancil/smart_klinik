# routes/api/klinik/daftar_pasien.py

from flask import Blueprint, request, jsonify, session
from extensions.db import get_db
from datetime import datetime, timezone, timedelta
from routes.api.satu_sehat.oauth_satusehat import get_satusehat_config


from routes.api.satu_sehat.encounter_satusehat_inprogress import (
    create_encounter_inprogress_full_payload,
    put_encounter_inprogress_to_satusehat
)



daftar_pasien = Blueprint("daftar_pasien", __name__)

# ==============================
# AMBIL RUANGAN AKSES ROLE
# ==============================
def get_ruangan_access(role_id):
    conn = get_db()
    cur = conn.cursor()
    cur.execute("""
        SELECT ruangan_id
        FROM role_klinik_map
        WHERE role_id = %s
    """, (role_id,))
    rows = cur.fetchall()
    cur.close()
    conn.close()
    return [r[0] for r in rows]


# ==============================
# LIST PASIEN KLINIK
# ==============================
@daftar_pasien.route("/api/klinik/pasien", methods=["GET"])
def get_pasien_klinik():
    if "role_id" not in session:
        return jsonify([])

    role_id = session["role_id"]
    akses_ruangan = get_ruangan_access(role_id)

    if not akses_ruangan:
        return jsonify([])

    cari = request.args.get("search", "").strip()
    ruangan = request.args.get("ruangan", "").strip()
    dokter = request.args.get("dokter", "").strip()
    start_date = request.args.get("start_date", "")
    end_date = request.args.get("end_date", "")

    # 🔥 TAMBAHAN SORT (AMAN)
    sort_antrian = request.args.get("sort_antrian", "asc").lower()
    if sort_antrian not in ("asc", "desc"):
        sort_antrian = "asc"

    query = """
        SELECT 
            k.kunjungan_id,
            p.pasien_id,
            k.nomor_antrian,
            k.nomor_kunjungan,
            r.ruangan_nama,
            p.no_rm,
            p.nama_lengkap,
            TRIM(
                COALESCE(d.gelar_depan || ' ', '') ||
                d.nama_dokter ||
                COALESCE(' ' || d.gelar_belakang, '')
            ) AS nama_dokter,
            COALESCE(cb.cara_bayar_nama, '-') AS cara_bayar,
            COALESCE(pen.penjamin_nama, '-') AS penjamin,
            COALESCE(k.status_antrian, '-') AS status_antrian,
            TO_CHAR(k.tanggal_kunjungan, 'YYYY-MM-DD') AS tanggal_kunjungan,

            k.ruangan_id,
            k.dokter_id,
            k.cara_bayar_id,
            r.kelas_pelayanan_id,
            r.instalasi_id,
            k.penjamin_id

        FROM kunjungan_trx k
        JOIN pasien_mst p ON p.pasien_id = k.pasien_id
        JOIN ruangan_mst r ON r.ruangan_id = k.ruangan_id
        JOIN cara_bayar_mst cb ON cb.cara_bayar_id = k.cara_bayar_id
        LEFT JOIN dokter_mst d ON d.dokter_id = k.dokter_id
        LEFT JOIN penjamin_mst pen ON pen.penjamin_id = k.penjamin_id
        WHERE k.batal_periksa_id IS NULL
          AND k.ruangan_id = ANY(%s)
    """

    params = [akses_ruangan]

    if ruangan:
        query += " AND k.ruangan_id = %s"
        params.append(ruangan)

    if dokter:
        query += " AND k.dokter_id = %s"
        params.append(dokter)

    if start_date and end_date:
        query += " AND DATE(k.tanggal_kunjungan) BETWEEN %s AND %s"
        params.extend([start_date, end_date])

    if cari:
        like = f"%{cari}%"
        query += """
            AND (
                p.no_rm ILIKE %s
                OR p.nama_lengkap ILIKE %s
                OR k.nomor_kunjungan ILIKE %s
            )
        """
        params.extend([like, like, like])

    # 🔥 GANTI ORDER BY SAJA (INI KUNCI)
    query += f" ORDER BY k.nomor_antrian {sort_antrian.upper()} LIMIT 500"

    conn = get_db()
    cur = conn.cursor()
    cur.execute(query, tuple(params))
    rows = cur.fetchall()
    cur.close()
    conn.close()

    return jsonify([
        {
            "kunjungan_id": r[0],
            "pasien_id": r[1],
            "nomor_antrian": r[2],
            "nomor_kunjungan": r[3],
            "ruangan": r[4],
            "no_rm": r[5],
            "nama_lengkap": r[6],
            "dokter": r[7],
            "carabayar": r[8],
            "penjamin": r[9],
            "status_antrian": r[10],
            "tanggal": r[11],

            "ruangan_id": r[12],
            "dokter_id": r[13],
            "cara_bayar_id": r[14],
            "kelas_pelayanan_id": r[15],
            "instalasi_id": r[16],
            "penjamin_id": r[17]
        }
        for r in rows
    ])





# ==============================
# DROPDOWN FILTER
# ==============================
@daftar_pasien.route("/api/klinik/filter", methods=["GET"])
def get_filter_klinik():
    if "role_id" not in session:
        return jsonify({"ruangan": [], "dokter": []})

    role_id = session["role_id"]
    akses_ruangan = get_ruangan_access(role_id)

    conn = get_db()
    cur = conn.cursor()

    cur.execute("""SELECT ruangan_id, ruangan_nama 
                   FROM ruangan_mst 
                   WHERE ruangan_id = ANY(%s) ORDER BY ruangan_nama""", 
                   (akses_ruangan,))
    ruangan_data = [{"id": r[0], "nama": r[1]} for r in cur.fetchall()]

    # Jika belum ada mapping ruangan → dokter
    try:
        cur.execute("""SELECT DISTINCT d.dokter_id, d.nama_dokter 
                       FROM dokter_mst d
                       JOIN dokter_ruangan_map rdm ON rdm.dokter_id = d.dokter_id
                       WHERE rdm.ruangan_id = ANY(%s)
                       ORDER BY d.nama_dokter""", 
                       (akses_ruangan,))
        dokter_data = [{"id": d[0], "nama": d[1]} for d in cur.fetchall()]
    except:
        dokter_data = []

    cur.close()
    conn.close()

    return jsonify({"ruangan": ruangan_data, "dokter": dokter_data})

@daftar_pasien.route("/api/klinik/panggil/<int:kunjungan_id>", methods=["POST"])
def panggil_pasien(kunjungan_id):
    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        UPDATE kunjungan_trx
        SET status_antrian = 'DIPANGGIL',
            updated_at = NOW()
        WHERE kunjungan_id = %s
          AND status_antrian = 'ANTRIAN'
        RETURNING nomor_antrian, ruangan_id
    """, (kunjungan_id,))

    result = cur.fetchone()
    conn.commit()
    cur.close()
    conn.close()

    # ❌ GAGAL → status bukan ANTRIAN
    if not result:
        return jsonify({
            "success": False,
            "msg": "Pasien tidak dalam status ANTRIAN"
        }), 400

    # ✅ BERHASIL
    return jsonify({
        "success": True,
        "nomor_antrian": result[0],
        "ruangan_id": result[1]
    })


@daftar_pasien.route("/api/klinik/display", methods=["GET"])
def display_antrian():
    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT nomor_antrian, ruangan_nama FROM kunjungan_trx k
        JOIN ruangan_mst r ON r.ruangan_id = k.ruangan_id
        WHERE status_antrian = 'DIPANGGIL'
        ORDER BY k.updated_at DESC LIMIT 1
    """)
    current = cur.fetchone()

    cur.execute("""
        SELECT nomor_antrian, nama_lengkap
        FROM kunjungan_trx k
        JOIN pasien_mst p ON p.pasien_id = k.pasien_id
        WHERE status_antrian = 'ANTRIAN'
        ORDER BY nomor_antrian ASC LIMIT 5
    """)
    next_rows = cur.fetchall()

    cur.close(); conn.close()

    return jsonify({
        "current": { "nomor": current[0], "ruangan": current[1] } if current else None,
        "next": [{"nomor": r[0], "nama": r[1]} for r in next_rows]
    })

# ==============================
# SEARCH DIAGNOSA X
# ==============================
@daftar_pasien.route("/api/diagnosa_x/search")
def search_diagnosa_x():
    q = request.args.get("q", "").strip().lower()
    if not q:
        return jsonify([])

    conn = get_db()
    cur = conn.cursor()

    like = f"%{q}%"
    cur.execute("""
        SELECT diagnosa_x_id, diagnosa_x_kode, diagnosa_x_nama
        FROM diagnosa_x_mst
        WHERE status = TRUE
        AND (LOWER(diagnosa_x_kode) LIKE %s OR LOWER(diagnosa_x_nama) LIKE %s)
        ORDER BY diagnosa_x_kode ASC
        LIMIT 20
    """, (like, like))

    rows = cur.fetchall()
    cur.close()
    conn.close()

    return jsonify([
        {"id": r[0], "kode": r[1], "nama": r[2]} for r in rows
    ])


# ==============================
# SEARCH DIAGNOSA IX
# ==============================
@daftar_pasien.route("/api/diagnosa_ix/search")
def search_diagnosa_ix():
    q = request.args.get("q", "").strip().lower()
    if not q:
        return jsonify([])

    conn = get_db()
    cur = conn.cursor()

    like = f"%{q}%"
    cur.execute("""
        SELECT diagnosa_ix_id, diagnosa_ix_kode, diagnosa_ix_nama
        FROM diagnosa_ix_mst
        WHERE status = TRUE
        AND (LOWER(diagnosa_ix_kode) LIKE %s OR LOWER(diagnosa_ix_nama) LIKE %s)
        ORDER BY diagnosa_ix_kode ASC
        LIMIT 20
    """, (like, like))

    rows = cur.fetchall()
    cur.close()
    conn.close()

    return jsonify([
        {"id": r[0], "kode": r[1], "nama": r[2]} for r in rows
    ])

# ==============================
# SEARCH OBAT AUTOCOMPLETE
# ==============================
@daftar_pasien.route("/api/obat/search", methods=["GET"])
def search_obat():
    keyword = request.args.get("q", "").strip()

    conn = get_db()
    cur = conn.cursor()

    query = """
        SELECT 
            o.obat_id,
            o.nama_obat,
            o.kekuatan,
            o.satuan_kekuatan,
            COALESCE(SUM(b.qty_sisa), 0) AS stok_apotek
        FROM obat_mst o
        LEFT JOIN obat_batch_stok b 
            ON b.obat_id = o.obat_id
            AND b.ruangan_id = 4
            AND b.status = TRUE
        WHERE o.nama_obat ILIKE %s
        GROUP BY o.obat_id, o.nama_obat,o.kekuatan,o.satuan_kekuatan
        ORDER BY o.nama_obat
        LIMIT 20;
    """

    cur.execute(query, ('%' + keyword + '%',))
    rows = cur.fetchall()
    cur.close()
    conn.close()

    return jsonify([
    {
        "id": r[0],
        "nama": r[1],
        "kekuatan": r[2],
        "satuan_kekuatan": r[3],
        "stok": int(r[4])
    }
    for r in rows
])



@daftar_pasien.route("/api/klinik/kunjungan/masuk_pemeriksaan", methods=["POST"])
def masuk_pemeriksaan():
    data = request.json or {}
    kunjungan_id = data.get("kunjungan_id")

    if not kunjungan_id:
        return jsonify({"success": False, "msg": "kunjungan_id wajib"}), 400

    conn = get_db()
    cur = conn.cursor()

    try:
        cur.execute(
            """
            SELECT
                k.satusehat_encounter_id,
                k.satusehat_inprogress_at,
                k.tanggal_kunjungan,
                k.nomor_kunjungan        AS registration_id,
                p.satusehat_id           AS patient_id,
                p.nama_lengkap           AS patient_name,
                d.satusehat_id           AS practitioner_id,
                d.nama_dokter            AS practitioner_name,
                r.satusehat_id           AS location_id,
                r.ruangan_nama           AS location_name
            FROM kunjungan_trx k
            JOIN pasien_mst  p ON p.pasien_id  = k.pasien_id
            JOIN dokter_mst  d ON d.dokter_id  = k.dokter_id
            JOIN ruangan_mst r ON r.ruangan_id = k.ruangan_id
            WHERE k.kunjungan_id = %s
            """,
            (kunjungan_id,),
        )

        row = cur.fetchone()
        if not row:
            return jsonify({"success": False, "msg": "Kunjungan tidak ditemukan"}), 404

        (
            encounter_id,
            inprogress_at,
            arrived_at,
            registration_id,
            patient_id,
            patient_name,
            practitioner_id,
            practitioner_name,
            location_id,
            location_name,
        ) = row

        if not encounter_id:
            return jsonify({"success": False, "msg": "Encounter SATUSEHAT belum ada"}), 400

        if inprogress_at:
            return jsonify({"success": True, "msg": "Sudah masuk pemeriksaan"})

        # =====================================================
        # ⏱️ NORMALISASI WAKTU (INI KUNCI BIAR SATUSEHAT TERIMA)
        # =====================================================
        now_dt = datetime.now(timezone.utc)

        # arrived_at dari DB
        if isinstance(arrived_at, datetime):
            if arrived_at.tzinfo is None:
                arrived_at = arrived_at.replace(tzinfo=timezone.utc)
        else:
            # kalau DATE (tanpa jam)
            arrived_at = datetime.combine(
                arrived_at,
                datetime.min.time(),
                tzinfo=timezone.utc
            )

        # 🔥 RULE SATUSEHAT: arrived_at HARUS < inprogress_at
        if arrived_at >= now_dt:
            arrived_at = now_dt - timedelta(minutes=1)

        arrived_at_iso = arrived_at.isoformat()
        now_iso = now_dt.isoformat()

        # =====================================================
        # ORG ID (WAJIB)
        # =====================================================
        config = get_satusehat_config()
        org_id = config["organization_id"]

        # =====================================================
        # PAYLOAD SATUSEHAT
        # =====================================================
        payload = create_encounter_inprogress_full_payload(
            encounter_id=encounter_id,
            registration_id=registration_id,
            org_id=org_id,
            patient_id=patient_id,
            patient_name=patient_name,
            practitioner_id=practitioner_id,
            practitioner_name=practitioner_name,
            location_id=location_id,
            location_name=location_name,
            arrived_at=arrived_at_iso,
            inprogress_at=now_iso,
        )

        ok, resp = put_encounter_inprogress_to_satusehat(encounter_id, payload)
        if not ok:
            raise Exception(resp)

        # =====================================================
        # UPDATE DB LOKAL
        # =====================================================
        cur.execute(
            """
            UPDATE kunjungan_trx
            SET
                satusehat_inprogress_at = %s,
                satusehat_encounter_status = 'in-progress'
            WHERE kunjungan_id = %s
            """,
            (now_iso, kunjungan_id),
        )

        conn.commit()
        return jsonify({"success": True})

    except Exception as e:
        conn.rollback()
        print("[ERROR MASUK PEMERIKSAAN]", e)
        return jsonify({"success": False, "msg": "Gagal update SATUSEHAT"}), 500

    finally:
        cur.close()
        conn.close()


# ==============================
# RIWAYAT KUNJUNGAN PASIEN (POPUP)
# ==============================
@daftar_pasien.route("/api/klinik/pasien/<int:pasien_id>/riwayat", methods=["GET"])
def riwayat_kunjungan_pasien(pasien_id):
    if "role_id" not in session:
        return jsonify([])

    exclude_kunjungan_id = request.args.get("exclude_kunjungan_id")

    conn = get_db()
    cur = conn.cursor()

    try:
        query = """
            SELECT
                k.kunjungan_id,
                k.nomor_kunjungan,
                TO_CHAR(k.tanggal_kunjungan, 'YYYY-MM-DD') AS tanggal_kunjungan,
                r.ruangan_nama,
                TRIM(COALESCE(d.gelar_depan || ' ', '') || d.nama_dokter || COALESCE(' ' || d.gelar_belakang, '')) AS nama_dokter,

                -- cek apakah ada SOAP
                EXISTS (
                    SELECT 1 FROM soap_trx s
                    WHERE s.kunjungan_id = k.kunjungan_id
                ) AS ada_soap,

                -- ringkasan diagnosa (ICD-10 utama saja)
                (
                    SELECT string_agg(dx.diagnosa_x_nama, ', ')
                    FROM soap_trx s
                    JOIN soap_diagnosa_icd10_trx sd ON sd.soap_id = s.soap_id
                    JOIN diagnosa_x_mst dx ON dx.diagnosa_x_id = sd.diagnosa_x_id
                    WHERE s.kunjungan_id = k.kunjungan_id
                      AND sd.kelompok = 'utama'
                ) AS diagnosa_utama

            FROM kunjungan_trx k
            JOIN ruangan_mst r ON r.ruangan_id = k.ruangan_id
            LEFT JOIN dokter_mst d ON d.dokter_id = k.dokter_id
            WHERE k.pasien_id = %s
              AND k.batal_periksa_id IS NULL
        """

        params = [pasien_id]

        if exclude_kunjungan_id:
            query += " AND k.kunjungan_id <> %s"
            params.append(exclude_kunjungan_id)

        query += " ORDER BY k.tanggal_kunjungan DESC LIMIT 50"

        cur.execute(query, tuple(params))
        rows = cur.fetchall()

        return jsonify([
            {
                "kunjungan_id": r[0],
                "nomor_kunjungan": r[1],   # 🔥 INI
                "tanggal": r[2],
                "ruangan": r[3],
                "dokter": r[4],
                "ada_soap": bool(r[5]),
                "diagnosa": r[6] or "-"
            }
            for r in rows
        ])

    except Exception as e:
        print("[ERROR RIWAYAT KUNJUNGAN]", e)
        return jsonify([]), 500

    finally:
        cur.close()
        conn.close()
