from flask import Blueprint, jsonify, request, session, render_template
from extensions.db import get_db
from routes.api.satu_sehat.oauth_satusehat import get_token
from routes.api.satu_sehat.dokter_satusehat import find_practitioner_in_satusehat
from routes.api.satu_sehat.pasien_satusehat import find_patient_in_satusehat



pendaftaran_pasien_api = Blueprint(
    "pendaftaran_pasien_api",
    __name__,
    url_prefix="/api/pendaftaran/pasien"
)
# ================================================================
# GET: Semua Combo Box untuk Pendaftaran Pasien & Kunjungan
# ================================================================
@pendaftaran_pasien_api.route("/options", methods=["GET"])
def get_options():
    conn = get_db()
    cur = conn.cursor()

    # -------------------- IDENTITAS --------------------
    cur.execute("""
        SELECT identitas_id, nama_identitas
        FROM identitas_mst
        WHERE status = TRUE
        ORDER BY identitas_id;
    """)
    identitas = [{"identitas_id": r[0], "nama_identitas": r[1]} for r in cur.fetchall()]

    # -------------------- PENDIDIKAN --------------------
    cur.execute("""
        SELECT pendidikan_id, nama_pendidikan
        FROM pendidikan_mst
        WHERE status = TRUE
        ORDER BY nama_pendidikan;
    """)
    pendidikan = [{"pendidikan_id": r[0], "nama_pendidikan": r[1]} for r in cur.fetchall()]

    # -------------------- PEKERJAAN --------------------
    cur.execute("""
        SELECT pekerjaan_id, nama_pekerjaan
        FROM pekerjaan_mst
        WHERE status = TRUE
        ORDER BY nama_pekerjaan;
    """)
    pekerjaan = [{"pekerjaan_id": r[0], "nama_pekerjaan": r[1]} for r in cur.fetchall()]

    # -------------------- STATUS PERKAWINAN --------------------
    cur.execute("""
        SELECT statusperkawinan_id, nama_status
        FROM statusperkawinan_mst
        WHERE status = TRUE
        ORDER BY nama_status;
    """)
    statusperkawinan = [{"statusperkawinan_id": r[0], "nama_status": r[1]} for r in cur.fetchall()]

    # -------------------- AGAMA --------------------
    cur.execute("""
        SELECT agama_id, nama_agama
        FROM agama_mst
        WHERE status = TRUE
        ORDER BY nama_agama;
    """)
    agama = [{"agama_id": r[0], "nama_agama": r[1]} for r in cur.fetchall()]

    # -------------------- RUANGAN / POLI --------------------
    cur.execute("""
        SELECT ruangan_id, ruangan_nama
        FROM ruangan_mst
        WHERE status = TRUE and instalasi_id in ('1','2')
        ORDER BY ruangan_nama;
    """)
    ruangan = [{"ruangan_id": r[0], "ruangan_nama": r[1]} for r in cur.fetchall()]

    # -------------------- CARA BAYAR --------------------
    cur.execute("""
        SELECT cara_bayar_id, cara_bayar_nama
        FROM cara_bayar_mst
        WHERE status = TRUE
        ORDER BY cara_bayar_nama;
    """)
    carabayar = [{"cara_bayar_id": r[0], "cara_bayar_nama": r[1]} for r in cur.fetchall()]

    # -------------------- KASUS PENYAKIT --------------------
    cur.execute("""
        SELECT kasuspenyakit_id, kasuspenyakit_nama
        FROM kasuspenyakit_mst
        WHERE status = TRUE
        ORDER BY kasuspenyakit_nama;
    """)
    kasuspenyakit = [{"kasuspenyakit_id": r[0], "kasuspenyakit_nama": r[1]} for r in cur.fetchall()]

    cur.close()
    conn.close()

    return jsonify({
        "identitas": identitas,
        "pendidikan": pendidikan,
        "pekerjaan": pekerjaan,
        "statusperkawinan": statusperkawinan,
        "agama": agama,
        "ruangan": ruangan,
        "carabayar": carabayar,
        "kasuspenyakit": kasuspenyakit
    })


# ================================================================
# GET: Penjamin Berdasarkan Cara Bayar
# ================================================================
@pendaftaran_pasien_api.route("/penjamin", methods=["GET"])
def get_penjamin():
    carabayar_id = request.args.get("cara_bayar_id")
    if not carabayar_id:
        return jsonify([])

    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT penjamin_id, penjamin_nama
        FROM penjamin_mst
        WHERE status = TRUE AND cara_bayar_id = %s
        ORDER BY penjamin_nama;
    """, (carabayar_id,))

    rows = cur.fetchall()

    cur.close()
    conn.close()

    return jsonify([
        {"penjamin_id": r[0], "penjamin_nama": r[1]}
        for r in rows
    ])


# ================================================================
# Autocomplete Kelurahan  ✅ FIX: Kelurahan ID dikirim ke FE
# ================================================================
@pendaftaran_pasien_api.route("/kelurahan", methods=["GET"])
def get_kelurahan():
    search = request.args.get("search", "").strip()
    if not search:
        return jsonify([])

    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT 
            kel.kelurahan_id,
            kel.nama_kelurahan,
            kec.nama_kecamatan,
            kab.nama_kotakabupaten,
            prov.nama_provinsi
        FROM kelurahan_mst kel
        JOIN kecamatan_mst kec ON kec.kecamatan_id = kel.kecamatan_id
        JOIN kotakabupaten_mst kab ON kab.kotakabupaten_id = kec.kotakabupaten_id
        JOIN provinsi_mst prov ON prov.provinsi_id = kab.provinsi_id
        WHERE kel.status = TRUE
          AND kec.status = TRUE
          AND kab.status = TRUE
          AND prov.status = TRUE
          AND kel.nama_kelurahan ILIKE %s
        ORDER BY kel.nama_kelurahan
        LIMIT 50;
    """, (f"%{search}%",))

    rows = cur.fetchall()

    results = [{
        "kelurahan_id": r[0],   # ⭐ wajib untuk insert DB
        "label": f"{r[1]}, {r[2]}, {r[3]}, {r[4]}"
    } for r in rows]

    cur.close()
    conn.close()

    return jsonify(results)



# ================================================================
# GET: Dokter Berdasarkan Ruangan / Poli
# ================================================================
@pendaftaran_pasien_api.route("/dokter", methods=["GET"])
def get_dokter_by_ruangan():
    ruangan_id = request.args.get("ruangan_id")
    if not ruangan_id:
        return jsonify([])

    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT
            d.dokter_id,
            TRIM(
                COALESCE(d.gelar_depan || ' ', '') ||
                d.nama_dokter ||
                COALESCE(' ' || d.gelar_belakang, '')
            ) AS nama_lengkap
        FROM dokter_mst d
        JOIN dokter_ruangan_map m ON m.dokter_id = d.dokter_id
        WHERE m.ruangan_id = %s
        ORDER BY nama_lengkap;
    """, (ruangan_id,))

    rows = cur.fetchall()
    cur.close()
    conn.close()

    return jsonify([
        {"dokter_id": r[0], "nama_dokter": r[1]}
        for r in rows
    ])

@pendaftaran_pasien_api.route("/kunjungan/save", methods=["POST"])
def simpan_pasien_kunjungan():
    data = request.form
    print("=== DEBUG RECEIVED FORM ===")
    for k, v in request.form.items():
        print(k, "=", v)

    conn = get_db()
    cur = conn.cursor()

    try:
        nik = data.get("nomor_identitas")
        ruangan_id = data.get("ruangan_id")
        pasien_id_form = data.get("pasien_id")

        # =====================================
        # 1. CEK / INSERT PASIEN
        # =====================================
        if pasien_id_form:
            cur.execute("""
                SELECT pasien_id, no_rm
                FROM pasien_mst
                WHERE pasien_id = %s
            """, (pasien_id_form,))
            pasien_lama = cur.fetchone()
        else:
            cur.execute("""
                SELECT pasien_id, no_rm
                FROM pasien_mst
                WHERE nomor_identitas = %s
            """, (nik,))
            pasien_lama = cur.fetchone()

        # =====================================
        # PASIEN LAMA
        # =====================================
        if pasien_lama:
            pasien_id, nomor_rm = pasien_lama
            status_pengunjung = "PASIEN LAMA"

            # ✅ UPDATE DATA PASIEN (INI SAJA YANG DITAMBAHKAN)
            cur.execute("""
                UPDATE pasien_mst SET
                    identitas_id        = %s,
                    nomor_identitas     = %s,
                    nama_lengkap        = %s,
                    jenis_kelamin       = %s,
                    tempat_lahir        = %s,
                    tanggal_lahir       = %s,
                    alamat              = %s,
                    kelurahan_id        = %s,
                    no_telepon          = %s,
                    pendidikan_id       = %s,
                    pekerjaan_id        = %s,
                    statusperkawinan_id = %s,
                    agama_id            = %s,
                    golongan_darah      = %s,
                    nama_ibu            = %s
                WHERE pasien_id = %s
            """, (
                data.get("identitas_id"),
                data.get("nomor_identitas"),
                data.get("nama_lengkap"),
                data.get("jenis_kelamin"),
                data.get("tempat_lahir"),
                data.get("tanggal_lahir"),
                data.get("alamat"),
                data.get("kelurahan_id"),
                data.get("no_telepon"),
                data.get("pendidikan_id"),
                data.get("pekerjaan_id"),
                data.get("statusperkawinan_id"),
                data.get("agama_id"),
                data.get("golongan_darah"),
                data.get("nama_ibu"),
                pasien_id
            ))

            cur.execute("""
                SELECT COUNT(*)
                FROM kunjungan_trx
                WHERE pasien_id = %s AND ruangan_id = %s
            """, (pasien_id, ruangan_id))

            status_kunjungan = (
                "KUNJUNGAN LAMA"
                if cur.fetchone()[0] > 0
                else "KUNJUNGAN BARU"
            )

        # =====================================
        # PASIEN BARU
        # =====================================
        else:
            status_pengunjung = "PASIEN BARU"
            status_kunjungan = "KUNJUNGAN BARU"

            cur.execute("""
                INSERT INTO pasien_mst (
                    identitas_id, nomor_identitas, nama_lengkap,
                    jenis_kelamin, tempat_lahir, tanggal_lahir,
                    alamat, kelurahan_id, no_telepon,
                    pendidikan_id, pekerjaan_id, statusperkawinan_id,
                    agama_id, golongan_darah, nama_ibu,
                    created_at
                )
                VALUES (
                    %(identitas_id)s, %(nomor_identitas)s, %(nama_lengkap)s,
                    %(jenis_kelamin)s, %(tempat_lahir)s, %(tanggal_lahir)s,
                    %(alamat)s, %(kelurahan_id)s, %(no_telepon)s,
                    %(pendidikan_id)s, %(pekerjaan_id)s, %(statusperkawinan_id)s,
                    %(agama_id)s, %(golongan_darah)s, %(nama_ibu)s,
                    NOW()::timestamp(0)
                )
                RETURNING pasien_id, no_rm
            """, data)

            pasien_id, nomor_rm = cur.fetchone()

        # =====================================
        # 🚫 CEK KUNJUNGAN AKTIF
        # =====================================
        cur.execute("""
            SELECT kunjungan_id, status_antrian, nomor_kunjungan,
                   k.tanggal_kunjungan, r.ruangan_nama
            FROM kunjungan_trx k
            JOIN ruangan_mst r ON r.ruangan_id = k.ruangan_id
            WHERE pasien_id = %s
              AND status_antrian <> 'LUNAS'
              AND status_kunjungan <> 'BATAL'
            ORDER BY tanggal_kunjungan DESC
            LIMIT 1
        """, (pasien_id,))

        kunjungan_aktif = cur.fetchone()
        if kunjungan_aktif:
            return jsonify({
                "status": "blocked",
                "message": "Pasien masih memiliki kunjungan aktif.",
                "kunjungan_id": kunjungan_aktif[0],
                "status_antrian": kunjungan_aktif[1],
                "nomor_kunjungan": kunjungan_aktif[2],
                "tanggal_kunjungan": kunjungan_aktif[3],
                "ruangan": kunjungan_aktif[4]
            }), 400

        # =====================================
        # 2. INSERT KUNJUNGAN
        # =====================================
        cur.execute("""
            INSERT INTO kunjungan_trx (
                pasien_id, tanggal_kunjungan,
                ruangan_id, dokter_id, cara_bayar_id,
                penjamin_id, kasuspenyakit_id, users_id,
                status_pengunjung, status_kunjungan, umur,
                created_at
            ) VALUES (
                %s, %s, %s, %s, %s,
                %s, %s, %s,
                %s, %s, %s,
                NOW()::timestamp(0)
            )
            RETURNING kunjungan_id, nomor_kunjungan, nomor_antrian
        """, (
            pasien_id,
            data.get("tanggal_kunjungan"),
            ruangan_id,
            data.get("dokter_id"),
            data.get("cara_bayar_id"),
            data.get("penjamin_id"),
            data.get("kasuspenyakit_id"),
            session.get("users_id", 1),
            status_pengunjung,
            status_kunjungan,
            data.get("umur")
        ))

        kunjungan_id, nomor_kunjungan, nomor_antrian = cur.fetchone()
        conn.commit()

        # =====================================
        # 3. BRIDGING SATUSEHAT (TIDAK DIUBAH)
        # =====================================
        try:
            dokter_id = data.get("dokter_id")
            ss_practitioner_id = get_or_create_dokter_satusehat_id(conn, dokter_id)

            cur.execute("SELECT nama_dokter FROM dokter_mst WHERE dokter_id=%s", (dokter_id,))
            practitioner_name = cur.fetchone()[0]

            ss_patient_id = get_or_create_pasien_satusehat_id(
                conn, pasien_id, data.get("nomor_identitas")
            )
            patient_name = data.get("nama_lengkap")

            cur.execute("""
                SELECT satusehat_id, ruangan_nama
                FROM ruangan_mst
                WHERE ruangan_id=%s
            """, (ruangan_id,))
            ss_location_id, location_name = cur.fetchone()

            cur.execute("""
                SELECT organization_id
                FROM config_satusehat
                WHERE environment='sandbox'
                LIMIT 1
            """)
            ORG_ID = cur.fetchone()[0]

            from datetime import datetime
            dt = datetime.fromisoformat(data.get("tanggal_kunjungan"))
            encounter_time = dt.strftime("%Y-%m-%dT%H:%M:%S+07:00")

            from routes.api.satu_sehat.encounter_satusehat import (
                create_encounter_payload,
                post_encounter_to_satusehat
            )

            payload = create_encounter_payload(
                ss_patient_id,
                patient_name,
                ss_practitioner_id,
                practitioner_name,
                ss_location_id,
                location_name,
                ORG_ID,
                nomor_kunjungan,
                encounter_time
            )

            ss_encounter_id = post_encounter_to_satusehat(payload)

            if ss_encounter_id:
                cur.execute("""
                    UPDATE kunjungan_trx
                    SET satusehat_encounter_id = %s
                    WHERE kunjungan_id = %s
                """, (ss_encounter_id, kunjungan_id))
                conn.commit()

        except Exception as e:
            print("!! ERROR SATUSEHAT:", str(e))

        return jsonify({
            "status": "success",
            "pasien_id": pasien_id,
            "kunjungan_id": kunjungan_id,
            "nomor_rm": nomor_rm,
            "nomor_kunjungan": nomor_kunjungan,
            "nomor_antrian": nomor_antrian,
            "status_pengunjung": status_pengunjung,
            "status_kunjungan": status_kunjungan
        })

    except Exception as e:
        conn.rollback()
        return jsonify({"status": "error", "message": str(e)}), 500

    finally:
        cur.close()
        conn.close()



# ================================================================
# Autocomplete Cari Pasien Lama by Nomor Identitas
# ================================================================
@pendaftaran_pasien_api.route("/search_pasien", methods=["GET"])
def search_pasien():
    search = request.args.get("search", "").strip()
    identitas_id = request.args.get("identitas_id")  # ⬅ TAMBAHAN FILTER

    if not search:
        return jsonify([])

    conn = get_db()
    cur = conn.cursor()

    query = """
        SELECT
            p.pasien_id,
            p.no_rm,
            p.nomor_identitas,
            p.nama_lengkap
        FROM pasien_mst p
        WHERE p.nomor_identitas ILIKE %s
    """
    params = [f"%{search}%"]

    # Jika dropdown identitas sudah dipilih → lakukan filter
    if identitas_id:
        query += " AND p.identitas_id = %s"
        params.append(identitas_id)

    query += """
        ORDER BY p.nomor_identitas
        LIMIT 20
    """

    cur.execute(query, params)
    rows = cur.fetchall()

    cur.close()
    conn.close()

    results = [{
        "pasien_id": r[0],
        "no_rm": r[1],
        "nomor_identitas": r[2],
        "label": f"{r[2]} - {r[3]}"
    } for r in rows]

    return jsonify(results)


# ================================================================
# GET: Detail Pasien by Pasien ID (untuk Auto-Fill Form)
# ================================================================
@pendaftaran_pasien_api.route("/cari_pasien", methods=["GET"])
def cari_pasien():
    pasien_id = request.args.get("pasien_id")
    if not pasien_id:
        return jsonify({"found": False})

    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT 
            p.pasien_id, p.no_rm,p.identitas_id,p.nomor_identitas, p.nama_lengkap,
            p.jenis_kelamin, p.tempat_lahir, p.tanggal_lahir,
            p.alamat, p.kelurahan_id,
            p.pendidikan_id, p.pekerjaan_id, p.statusperkawinan_id,
            p.agama_id, p.golongan_darah, p.no_telepon, p.nama_ibu,

            kel.nama_kelurahan,
            kec.kecamatan_id, kec.nama_kecamatan,
            kab.kotakabupaten_id, kab.nama_kotakabupaten,
            prov.provinsi_id, prov.nama_provinsi

        FROM pasien_mst p
        LEFT JOIN kelurahan_mst kel ON kel.kelurahan_id = p.kelurahan_id
        LEFT JOIN kecamatan_mst kec ON kec.kecamatan_id = kel.kecamatan_id
        LEFT JOIN kotakabupaten_mst kab ON kab.kotakabupaten_id = kec.kotakabupaten_id
        LEFT JOIN provinsi_mst prov ON prov.provinsi_id = kab.provinsi_id
        WHERE p.pasien_id = %s
    """, (pasien_id,))

    row = cur.fetchone()
    cur.close()
    conn.close()

    if not row:
        return jsonify({"found": False})

    return jsonify({
    "found": True,
    "pasien_id": row[0],
    "no_rm": row[1],
    "identitas_id": row[2],          # 👍 identitas_id benar
    "nomor_identitas": row[3],
    "nama_lengkap": row[4],
    "jenis_kelamin": row[5],
    "tempat_lahir": row[6],
    "tanggal_lahir": str(row[7]),
    "alamat": row[8],

    "kelurahan_id": row[9],
    "kelurahan_label": f"{row[17]}, {row[19]}, {row[21]}, {row[23]}",

    "pendidikan_id": row[10],
    "pekerjaan_id": row[11],
    "statusperkawinan_id": row[12],
    "agama_id": row[13],
    "golongan_darah": row[14],
    "no_telepon": row[15],
    "nama_ibu": row[16]
})



# ================================================================
# Autocomplete Cari Pasien Lama by No. RM
# ================================================================
@pendaftaran_pasien_api.route("/search_rm", methods=["GET"])
def search_pasien_rm():
    search = request.args.get("search", "").strip()
    if not search:
        return jsonify([])

    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT
            p.pasien_id,
            p.no_rm,
            p.nomor_identitas,
            p.nama_lengkap
        FROM pasien_mst p
        WHERE p.no_rm ILIKE %s
        ORDER BY p.no_rm
        LIMIT 20
    """, (f"%{search}%",))

    rows = cur.fetchall()
    cur.close()
    conn.close()

    results = [{
        "pasien_id": r[0],
        "no_rm": r[1],
        "nomor_identitas": r[2],
        "label": f"{r[1]} - {r[3]}"  # NoRM - Nama
    } for r in rows]

    return jsonify(results)

# ================================================================
# CEK PASIEN DUPLIKAT (FINAL FIXED)
# ================================================================
@pendaftaran_pasien_api.route("/cek_duplikat", methods=["POST"])
def cek_duplikat():
    data = request.json

    nama = data.get("nama_lengkap")
    tgl = data.get("tanggal_lahir")
    ibu = data.get("nama_ibu")
    jk = data.get("jenis_kelamin")

    if not nama or not tgl or not ibu or not jk:
        # Data belum lengkap → Tidak bisa cek duplikat
        return jsonify({"found": False})

    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT 
            pasien_id, no_rm, nama_lengkap, tanggal_lahir, nama_ibu, alamat
        FROM pasien_mst
        WHERE 
            lower(nama_lengkap) = lower(%s)
            AND tanggal_lahir = %s
            AND (
                lower(nama_ibu) = lower(%s)
                OR jenis_kelamin = %s
            )
        LIMIT 1
    """, (nama, tgl, ibu, jk))

    row = cur.fetchone()
    cur.close()
    conn.close()

    if row:
        return jsonify({
            "found": True,
            "pasien_id": row[0],
            "no_rm": row[1],
            "nama_lengkap": row[2],
            "tanggal_lahir": str(row[3]),
            "nama_ibu": row[4],
            "alamat": row[5],
        })

    return jsonify({"found": False})
    # ================================================================
# PRINT: Kartu Kunjungan
# ================================================================
@pendaftaran_pasien_api.route("/print/kartu_kunjungan", methods=["GET"])
def print_kunjungan():
    pasien_id = request.args.get("pasien_id")
    kunjungan_id = request.args.get("kunjungan_id")

    if not pasien_id or not kunjungan_id:
        return "Data tidak lengkap!"

    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT 
            p.no_rm, p.nama_lengkap,
            kt.nomor_kunjungan, kt.tanggal_kunjungan,
            r.ruangan_nama, TRIM(
                COALESCE(d.gelar_depan || ' ', '') ||
                d.nama_dokter ||
                COALESCE(' ' || d.gelar_belakang, '')
            ) AS nama_lengkap,
            kt.nomor_antrian
        FROM kunjungan_trx kt
        JOIN pasien_mst p ON p.pasien_id = kt.pasien_id
        JOIN ruangan_mst r ON r.ruangan_id = kt.ruangan_id
        JOIN dokter_mst d ON d.dokter_id = kt.dokter_id
        WHERE kt.kunjungan_id = %s
    """, (kunjungan_id, ))

    data = cur.fetchone()
    cur.close()
    conn.close()

    if not data:
        return "Data kunjungan tidak ditemukan!"

    return render_template("print/kartu_kunjungan.html", data=data)

# ================================================================
# PRINT: Kartu Pasien
# ================================================================
@pendaftaran_pasien_api.route("/print/kartu_pasien", methods=["GET"])
def print_kartu_pasien():
    pasien_id = request.args.get("pasien_id")

    if not pasien_id:
        return "Data tidak lengkap!"

    conn = get_db()
    cur = conn.cursor()
    cur.execute("""
        SELECT
            p.no_rm,
            p.nama_lengkap,
            p.jenis_kelamin,
            p.tanggal_lahir,
            p.alamat
        FROM pasien_mst p
        WHERE p.pasien_id = %s
    """, (pasien_id,))
    data = cur.fetchone()
    cur.close()
    conn.close()

    if not data:
        return "Data pasien tidak ditemukan!"

    return render_template("print/kartu_pasien.html", data=data)

@pendaftaran_pasien_api.route("/auto_charge", methods=["GET"])
def get_auto_charge():
    ruangan_id = request.args.get("ruangan_id")
    cara_bayar_id = request.args.get("cara_bayar_id")

    if not ruangan_id or not cara_bayar_id:
        return jsonify([])

    conn = get_db()
    cur = conn.cursor()

    # Ambil kelas pelayanan ruangan
    cur.execute("""
        SELECT kelas_pelayanan_id 
        FROM ruangan_mst
        WHERE ruangan_id = %s
    """, (ruangan_id,))
    row = cur.fetchone()
    if not row:
        return jsonify([])

    kelas = row[0]

    # Ambil tindakan auto-charge
    cur.execute("""
        SELECT t.tindakan_id, t.tindakan_nama
        FROM tindakan_mst t
        WHERE t.auto_charge = TRUE AND t.status = TRUE
    """)
    tindakan_list = cur.fetchall()

    hasil = []

    for tid, nama in tindakan_list:
        # cari tarif
        cur.execute("""
            SELECT tarif_tindakan_id, tarif_total
            FROM tarif_tindakan_mst
            WHERE tindakan_id = %s
            AND kelas_pelayanan_id = %s
            AND cara_bayar_id = %s
            AND status = TRUE
            LIMIT 1
        """, (tid, kelas, cara_bayar_id))

        tarif = cur.fetchone()
        if not tarif:
            continue

        tarif_tindakan_id, harga = tarif

        # ambil komponen
        cur.execute("""
            SELECT komponen_tarif_id, jumlah
            FROM tarif_tindakan_komponen
            WHERE tarif_tindakan_id = %s
        """, (tarif_tindakan_id,))
        komponen = cur.fetchall()

        hasil.append({
            "id": tid,
            "nama": nama,
            "harga": float(harga),
            "kelas_pelayanan_id": kelas,
            "tarif_tindakan_id": tarif_tindakan_id,
            "komponen": [
                {"komponen_tarif_id": k[0], "jumlah": float(k[1])}
                for k in komponen
            ]
        })

    cur.close()
    conn.close()

    return jsonify(hasil)

@pendaftaran_pasien_api.route("/satusehat/token-test")
def satusehat_token_test():
    from routes.api.satu_sehat.oauth_satusehat import get_token
    return {"token": get_token()}

# =======================================
#  GET / CREATE SATUSEHAT PRACTITIONER
# =======================================
def get_or_create_dokter_satusehat_id(conn, dokter_id):
    cur = conn.cursor()
    cur.execute("SELECT nik, satusehat_id FROM dokter_mst WHERE dokter_id = %s", (dokter_id,))
    row = cur.fetchone()

    if not row:
        return None

    nik, ssid = row

    # Jika sudah tersimpan → langsung pakai
    if ssid:
        return ssid

    # Cari ke SATUSEHAT
    practitioner_id = find_practitioner_in_satusehat(nik)

    if practitioner_id:
        cur.execute("""
            UPDATE dokter_mst SET satusehat_id = %s WHERE dokter_id = %s
        """, (practitioner_id, dokter_id))
        conn.commit()

    return practitioner_id


# =======================================
#  GET / CREATE SATUSEHAT PATIENT
# =======================================
def get_or_create_pasien_satusehat_id(conn, pasien_id, nik):
    cur = conn.cursor()
    cur.execute("SELECT satusehat_id FROM pasien_mst WHERE pasien_id = %s", (pasien_id,))
    row = cur.fetchone()

    # ✔ Kalau sudah tersimpan → langsung return
    if row and row[0]:
        return row[0]

    # ✔ Cari ke SATUSEHAT pakai fungsi yang SUDAH ADA
    patient_id = find_patient_in_satusehat(nik)

    if patient_id:
        cur.execute("""
            UPDATE pasien_mst SET satusehat_id = %s
            WHERE pasien_id = %s
        """, (patient_id, pasien_id))
        conn.commit()

    return patient_id

def get_hari_from_tanggal(tanggal):
    import datetime
    hari_map = {
        0: "Senin",
        1: "Selasa",
        2: "Rabu",
        3: "Kamis",
        4: "Jumat",
        5: "Sabtu",
        6: "Minggu"
    }
    dt = datetime.date.fromisoformat(tanggal)
    return hari_map[dt.weekday()]

@pendaftaran_pasien_api.route("/jadwal_dokter", methods=["GET"])
def get_jadwal_dokter():
    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT
            j.jadwal_id,
            d.dokter_id,
            TRIM(
                COALESCE(d.gelar_depan || ' ', '') ||
                d.nama_dokter ||
                COALESCE(' ' || d.gelar_belakang, '')
            ) AS nama_dokter,
            r.ruangan_nama,
            j.hari,
            j.jam_mulai,
            j.jam_selesai
        FROM jadwal_dokter_mst j
        JOIN dokter_mst d ON d.dokter_id = j.dokter_id
        JOIN ruangan_mst r ON r.ruangan_id = j.ruangan_id
        WHERE d.status = TRUE
        ORDER BY j.hari, j.jam_mulai
    """)

    rows = cur.fetchall()
    cur.close()
    conn.close()

    return jsonify([
        {
            "jadwal_id": r[0],
            "dokter_id": r[1],
            "nama_dokter": r[2],
            "ruangan": r[3],
            "hari": r[4],
            "jam_mulai": r[5].strftime("%H:%M"),
            "jam_selesai": r[6].strftime("%H:%M")
        }
        for r in rows
    ])
