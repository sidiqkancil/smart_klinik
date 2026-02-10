from flask import Blueprint, request, jsonify, session
from extensions.db import get_db
from datetime import date

pembayaran_tagihan_pasien_api = Blueprint(
    "pembayaran_tagihan_pasien_api",
    __name__,
    url_prefix="/api/kasir/pembayaran_tagihan_pasien"
)

@pembayaran_tagihan_pasien_api.route("/list", methods=["GET"])
def list_pembayaran_tagihan():
    try:
        conn = get_db()
        cur = conn.cursor()

        # =========================
        # PARAMETER
        # =========================
        start_date = request.args.get("start_date")
        end_date   = request.args.get("end_date")
        search     = request.args.get("search", "").strip()
        instalasi  = request.args.get("instalasi")
        ruangan    = request.args.get("ruangan")
        penjamin   = request.args.get("penjamin")

        if not start_date or not end_date:
            today = date.today().strftime("%Y-%m-%d")
            start_date = start_date or today
            end_date   = end_date or today

        params = [start_date, end_date]
        filters = []

        if search:
            filters.append("""
                (
                    p.no_rm ILIKE %s OR
                    p.nama_lengkap ILIKE %s OR
                    k.nomor_kunjungan ILIKE %s
                )
            """)
            like = f"%{search}%"
            params.extend([like, like, like])

        if instalasi:
            filters.append("im.instalasi_id = %s")
            params.append(instalasi)

        if ruangan:
            filters.append("r.ruangan_id = %s")
            params.append(ruangan)

        if penjamin:
            filters.append("pj.penjamin_id = %s")
            params.append(penjamin)

        filter_sql = ""
        if filters:
            filter_sql = " AND " + " AND ".join(filters)

        # =========================
        # QUERY (AMAN – HANYA Nambah)
        # =========================
        cur.execute(f"""
            SELECT
                k.kunjungan_id,
                k.nomor_kunjungan,
                k.tanggal_kunjungan,
                p.no_rm,
                p.nama_lengkap,
                k.umur,
                im.instalasi_nama,
                r.ruangan_nama,
                TRIM(
                    COALESCE(d.gelar_depan || ' ', '') ||
                    d.nama_dokter ||
                    COALESCE(' ' || d.gelar_belakang, '')
                ) AS dokter,
                k.nomor_antrian,
                k.status_antrian,
                cb.cara_bayar_nama,
                pj.penjamin_nama,

                COALESCE(t.total_tindakan, 0) AS total_tindakan,
                COALESCE(o.total_obat, 0)     AS total_obat,
                COALESCE(pb.total_diskon, 0)  AS diskon,
                COALESCE(pb.total_pembayaran, 0) AS total_pembayaran,

                GREATEST(
                    (
                        COALESCE(t.total_tindakan, 0)
                      + COALESCE(o.total_obat, 0)
                      + COALESCE(pb.total_pembulatan, 0) - COALESCE(pb.total_diskon, 0)
                    )
                    - COALESCE(pb.total_pembayaran, 0),
                    0
                ) AS sisa_tagihan,

                -- 🔴 TAMBAHAN AMAN
                COALESCE(er.resep_pending, 0) AS resep_pending,
                er.nomor_eresep,
                er.tanggal_eresep

            FROM kunjungan_trx k
            JOIN pasien_mst p ON p.pasien_id = k.pasien_id
            JOIN ruangan_mst r ON r.ruangan_id = k.ruangan_id
            JOIN instalasi_mst im ON im.instalasi_id = r.instalasi_id
            JOIN dokter_mst d ON d.dokter_id = k.dokter_id
            JOIN cara_bayar_mst cb ON cb.cara_bayar_id = k.cara_bayar_id
            JOIN penjamin_mst pj ON pj.penjamin_id = k.penjamin_id

            LEFT JOIN (
                SELECT kunjungan_id, SUM(subtotal) AS total_tindakan
                FROM kunjungan_detail
                GROUP BY kunjungan_id
            ) t ON t.kunjungan_id = k.kunjungan_id

            LEFT JOIN (
                SELECT et.kunjungan_id, SUM(op.grand_total) AS total_obat
                FROM eresep_trx et
                JOIN obat_penjualan_trx op
                    ON op.obat_penjualan_id = et.obat_penjualan_id
                GROUP BY et.kunjungan_id
            ) o ON o.kunjungan_id = k.kunjungan_id

            LEFT JOIN (
                SELECT
                    kunjungan_id,
                    SUM(total_dibayar) AS total_pembayaran,
                    SUM(pembulatan)    AS total_pembulatan,
                    SUM(diskon_pelayanan)     AS total_diskon
                FROM pembayaran_kunjungan_trx
                GROUP BY kunjungan_id
            ) pb ON pb.kunjungan_id = k.kunjungan_id

            -- 🔴 E-RESEP BELUM VERIFIKASI
            LEFT JOIN (
                SELECT
                    kunjungan_id,
                    COUNT(*) AS resep_pending,
                    MAX(nomor_eresep) AS nomor_eresep,
                    MAX(created_at) AS tanggal_eresep
                FROM eresep_trx
                WHERE obat_penjualan_id IS NULL
                GROUP BY kunjungan_id
            ) er ON er.kunjungan_id = k.kunjungan_id

            WHERE
                k.batal_periksa_id IS NULL
                AND DATE(k.tanggal_kunjungan) BETWEEN %s AND %s
                {filter_sql}

            ORDER BY k.tanggal_kunjungan DESC
        """, params)

        rows = cur.fetchall()
        cur.close()
        conn.close()

        # =========================
        # JSON (TIDAK RUSAK)
        # =========================
        data = []
        for r in rows:
            data.append({
                "kunjungan_id": r[0],
                "nomor_kunjungan": r[1],
                "tanggal_kunjungan": r[2].strftime("%Y-%m-%d %H:%M") if r[2] else None,
                "no_rm": r[3],
                "nama_pasien": r[4],
                "umur": r[5],
                "instalasi_nama": r[6],
                "ruangan": r[7],
                "dokter": r[8],
                "nomor_antrian": r[9],
                "status_antrian": r[10],
                "cara_bayar": r[11],
                "penjamin": r[12],
                "total_tindakan": float(r[13]),
                "total_obat": float(r[14]),
                "diskon": float(r[15]),
                "total_pembayaran": float(r[16]),
                "sisa_tagihan": float(r[17]),

                # 🔴 FIELD BARU (opsional dipakai frontend)
                "resep_pending": int(r[18]),
                "nomor_eresep": r[19],
                "tanggal_eresep": r[20].strftime("%Y-%m-%d %H:%M") if r[20] else None
            })

        return jsonify(data)

    except Exception as e:
        print("🔥 ERROR LIST PEMBAYARAN:", e)
        return jsonify({"status": "error", "message": str(e)}), 500




@pembayaran_tagihan_pasien_api.route("/detail/<int:kunjungan_id>", methods=["GET"])
def detail_pembayaran(kunjungan_id):
    try:
        conn = get_db()
        cur = conn.cursor()

        # =========================
        # HEADER KUNJUNGAN
        # =========================
        cur.execute("""
            SELECT
                k.kunjungan_id,
                k.nomor_kunjungan,
                k.tanggal_kunjungan,
                p.no_rm,
                p.nama_lengkap,
                k.umur,
                im.instalasi_nama,
                r.ruangan_nama,
                TRIM(
                    COALESCE(d.gelar_depan || ' ', '') ||
                    d.nama_dokter ||
                    COALESCE(' ' || d.gelar_belakang, '')
                ) AS dokter,
                cb.cara_bayar_nama,
                pj.penjamin_nama
            FROM kunjungan_trx k
            JOIN pasien_mst p ON p.pasien_id = k.pasien_id
            JOIN ruangan_mst r ON r.ruangan_id = k.ruangan_id
            JOIN instalasi_mst im ON im.instalasi_id = r.instalasi_id
            JOIN dokter_mst d ON d.dokter_id = k.dokter_id
            JOIN cara_bayar_mst cb ON cb.cara_bayar_id = k.cara_bayar_id
            JOIN penjamin_mst pj ON pj.penjamin_id = k.penjamin_id
            WHERE k.kunjungan_id = %s 
        """, (kunjungan_id,))

        header = cur.fetchone()
        if not header:
            return jsonify({"message": "Kunjungan tidak ditemukan"}), 404

        header_data = {
            "kunjungan_id": header[0],
            "nomor_kunjungan": header[1],
            "tanggal_kunjungan": header[2].strftime("%Y-%m-%d %H:%M"),
            "no_rm": header[3],
            "nama_pasien": header[4],
            "umur": header[5],
            "instalasi": header[6],
            "ruangan": header[7],
            "dokter": header[8],
            "cara_bayar": header[9],
            "penjamin": header[10],
        }

        # =========================
        # TINDAKAN
        # =========================
        cur.execute("""
            SELECT
            k.kunjungan_detail_id, 
            k.kunjungan_id,
            tm.tindakan_nama,
    k.jumlah,
    k.harga,
    k.subtotal,
    k.tanggal_tindakan,           -- 🔥 INI
    rm.ruangan_nama,
    TRIM(
        COALESCE(d.gelar_depan || ' ', '') ||
        d.nama_dokter ||
        COALESCE(' ' || d.gelar_belakang, '')
    ) AS dokter
FROM kunjungan_detail k
JOIN tindakan_mst tm ON tm.tindakan_id = k.tindakan_id
JOIN ruangan_mst rm ON rm.ruangan_id = k.ruangan_id
JOIN dokter_mst d ON d.dokter_id = k.dokter_id
WHERE k.kunjungan_id = %s and k.pembayaran_kunjungan_id is null
ORDER BY k.tanggal_tindakan, k.kunjungan_detail_id
        """, (kunjungan_id,))

        tindakan = [{
    "kunjungan_detail_id": r[0],
    "kunjungan_id": r[1],
    "nama": r[2],
    "jumlah": r[3],
    "harga": float(r[4]),
    "subtotal": float(r[5]),
    "tgl_tindakan": r[6].strftime("%Y-%m-%d %H:%M"),
    "ruangan": r[7],
    "dokter": r[8]
}
    for r in cur.fetchall()
]


        # =========================
        # OBAT
        # =========================
        cur.execute("""
            SELECT
            op.obat_penjualan_id,
            op.no_penjualan,
            op.tanggal_penjualan,
            rm.ruangan_nama,                 -- 🔥 RUANGAN FARMASI
            op.grand_total,
            TRIM(
        COALESCE(d.gelar_depan || ' ', '') ||
        d.nama_dokter ||
        COALESCE(' ' || d.gelar_belakang, '')
    ) AS dokter
            FROM eresep_trx et
            JOIN obat_penjualan_trx op
            ON op.obat_penjualan_id = et.obat_penjualan_id
            JOIN ruangan_mst rm
            ON rm.ruangan_id = op.ruangan_farmasi_id
            join dokter_mst d on d.dokter_id = et.dokter_id
            WHERE et.kunjungan_id = %s and op.pembayaran_kunjungan_id is null
            ORDER BY op.tanggal_penjualan
        """, (kunjungan_id,))

        obat = [
    {
        "obat_penjualan_id": r[0],
        "no_penjualan": r[1],
        "tgl_transaksi": r[2].strftime("%Y-%m-%d %H:%M") if r[2] else None,
        "ruangan": r[3],          # 🔥 RUANGAN FARMASI
        "subtotal": float(r[4]),
        "dokter": r[5]
    }
    for r in cur.fetchall()
]


        cur.close()
        conn.close()

        return jsonify({
            "header": header_data,
            "tindakan": tindakan,
            "obat": obat
        })

    except Exception as e:
        print("🔥 ERROR DETAIL PEMBAYARAN:", e)
        return jsonify({
            "status": "error",
            "message": str(e)
        }), 500

@pembayaran_tagihan_pasien_api.route("/obat-detail/<int:obat_penjualan_id>", methods=["GET"])
def detail_item_obat(obat_penjualan_id):
    try:
        conn = get_db()
        cur = conn.cursor()

        cur.execute("""
            SELECT
                om.nama_obat,
                opd.qty_dilayani,
                opd.hpp_avg,
                opd.harga_jual,
                opd.diskon_rp,
                opd.ppn_rp,
                opd.subtotal
            FROM obat_penjualan_detail opd
            JOIN obat_mst om ON om.obat_id = opd.obat_id
            WHERE opd.obat_penjualan_id = %s
            ORDER BY opd.obat_penjualan_detail_id
        """, (obat_penjualan_id,))

        items = [
            {
                "nama_obat": r[0],
                "qty": r[1],
                "harga_satuan": float(r[2]),
                "harga": float(r[3]),
                "diskon": float(r[4]),
                "ppn": float(r[5]),
                "subtotal": float(r[6])
            }
            for r in cur.fetchall()
        ]

        cur.close()
        conn.close()

        return jsonify(items)

    except Exception as e:
        print("🔥 ERROR DETAIL OBAT:", e)
        return jsonify({"status": "error", "message": str(e)}), 500

@pembayaran_tagihan_pasien_api.route("/cara-bayar-keluar", methods=["GET"])
def list_cara_bayar_keluar():
    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT cara_bayar_keluar_id, cara_bayar_keluar_kode, cara_bayar_keluar_nama
        FROM cara_bayar_keluar_mst
        WHERE status = true
        ORDER BY cara_bayar_keluar_id
    """)

    data = [
        {
            "id": r[0],
            "kode": r[1],
            "nama": r[2]
        }
        for r in cur.fetchall()
    ]

    cur.close()
    conn.close()
    return jsonify(data)

@pembayaran_tagihan_pasien_api.route(
    "/cara-bayar-keluar/<string:kode>/detail",
    methods=["GET"]
)
def detail_cara_bayar_keluar(kode):
    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT
        d.cara_bayar_keluar_detail_id,
        d.channel_kode,
        d.channel_nama
        FROM cara_bayar_keluar_mst m
        JOIN cara_bayar_keluar_detail d
            ON d.cara_bayar_keluar_id = m.cara_bayar_keluar_id
        WHERE m.cara_bayar_keluar_kode = %s
          AND d.status = true
        ORDER BY d.channel_nama
    """, (kode.upper(),))

    data = [
        {
            "id": r[0],
            "kode": r[1],
            "nama": r[2]
        }
        for r in cur.fetchall()
    ]

    cur.close()
    conn.close()
    return jsonify(data)

@pembayaran_tagihan_pasien_api.route('/instalasi_by_role', methods=['GET'])
def get_instalasi_by_role():
    try:
        # Ambil role_id dari session login
        role_id = session.get('role_id') 
        
        # Validasi jika session kosong (user belum login/session habis)
        if not role_id:
            return jsonify({"status": "error", "message": "Session expired, silahkan login kembali"}), 401

        conn = get_db()
        cur = conn.cursor()
        
        query = """
            SELECT DISTINCT i.instalasi_id, i.instalasi_nama 
            FROM instalasi_mst i
            JOIN ruangan_mst r ON r.instalasi_id = i.instalasi_id
            JOIN role_klinik_map rkm ON rkm.ruangan_id = r.ruangan_id
            WHERE rkm.role_id = %s and i.instalasi_id in ('1','2') 
            ORDER BY i.instalasi_nama ASC
        """
        
        cur.execute(query, (role_id,))
        rows = cur.fetchall()
        
        data = [{"id": r[0], "nama": r[1]} for r in rows]
        
        cur.close()
        conn.close()
        return jsonify(data)
        
    except Exception as e:
        print("🔥 ERROR LOAD INSTALASI BY ROLE:", e)
        return jsonify({"status": "error", "message": str(e)}), 500

@pembayaran_tagihan_pasien_api.route('/ruangan_by_role', methods=['GET'])
def get_ruangan_by_role():
    try:
        # 1. Ambil role_id dari session
        role_id = session.get('role_id')
        if not role_id:
            return jsonify({"status": "error", "message": "Session habis"}), 401

        # 2. Ambil parameter instalasi_id dari request query
        instalasi_id = request.args.get("instalasi_id")
        if not instalasi_id:
            return jsonify([]) # Kembalikan list kosong jika instalasi belum dipilih

        conn = get_db()
        cur = conn.cursor()
        
        # 3. Query: Join ruangan_mst dengan role_klinik_map
        query = """
            SELECT DISTINCT r.ruangan_id, r.ruangan_nama 
            FROM ruangan_mst r
            JOIN role_klinik_map rkm ON rkm.ruangan_id = r.ruangan_id
            WHERE rkm.role_id = %s 
              AND r.instalasi_id = %s
            ORDER BY r.ruangan_nama ASC
        """
        
        cur.execute(query, (role_id, instalasi_id))
        rows = cur.fetchall()
        
        data = [{"id": r[0], "nama": r[1]} for r in rows]
        
        cur.close()
        conn.close()
        return jsonify(data)
        
    except Exception as e:
        print("🔥 ERROR LOAD RUANGAN BY ROLE:", e)
        return jsonify({"status": "error", "message": str(e)}), 500


@pembayaran_tagihan_pasien_api.route('/penjamin_list', methods=['GET'])
def get_penjamin_list():
    try:
        conn = get_db()
        cur = conn.cursor()
        
        # Query mengambil data penjamin yang aktif
        query = """
            SELECT cara_bayar_id, cara_bayar_nama 
            FROM cara_bayar_mst 
            where status = true
            ORDER BY cara_bayar_mst ASC
        """
        
        cur.execute(query)
        rows = cur.fetchall()
        
        data = [{"id": r[0], "nama": r[1]} for r in rows]
        
        cur.close()
        conn.close()
        return jsonify(data)
        
    except Exception as e:
        print("🔥 ERROR LOAD PENJAMIN:", e)
        return jsonify({"status": "error", "message": str(e)}), 500

@pembayaran_tagihan_pasien_api.route("/save", methods=["POST"])
def simpan_pembayaran():
    conn = None
    try:
        data = request.json
        users_id = session.get("users_id")

        if not users_id:
            return jsonify({"message": "Session habis"}), 401

        if not data or "kunjungan_id" not in data:
            return jsonify({"message": "kunjungan_id tidak ada di payload"}), 400

        kunjungan_id = data["kunjungan_id"]

        conn = get_db()
        cur = conn.cursor()
        conn.autocommit = False

        # =====================================================
        # 1️⃣ HITUNG TOTAL PEMBAYARAN (TUNAI + NON TUNAI)
        # =====================================================
        total_semua_bayar = 0
        for m in data.get("metode_bayar", []):
            total_semua_bayar += float(m.get("nominal", 0))

        pembulatan = float(data.get("pembulatan", 0))
        total_semua_bayar += pembulatan

        # =====================================================
        # 2️⃣ INSERT HEADER PEMBAYARAN
        # =====================================================
        cur.execute("""
            INSERT INTO pembayaran_kunjungan_trx (
                kunjungan_id,
                users_id,
                total_tindakan,
                total_obat,
                diskon_pelayanan,
                klaim_bpjs,
                klaim_asuransi,
                deposit,
                total_dibayar,
                pembulatan,
                keterangan
            )
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
            RETURNING pembayaran_kunjungan_id, no_pembayaran
        """, (
            kunjungan_id,
            users_id,
            data.get("total_tindakan", 0),
            data.get("total_obat", 0),
            data.get("diskon_pelayanan", 0),
            data.get("klaim_bpjs", 0),
            data.get("klaim_asuransi", 0),
            data.get("deposit", 0),
            total_semua_bayar,
            pembulatan,
            data.get("keterangan")
        ))

        pembayaran_id, no_pembayaran = cur.fetchone()

        # =====================================================
        # 3️⃣ INSERT METODE BAYAR
        # =====================================================
        for m in data.get("metode_bayar", []):
            cur.execute("""
                INSERT INTO pembayaran_kunjungan_metode_trx (
                    pembayaran_kunjungan_id,
                    cara_bayar_keluar_id,
                    cara_bayar_keluar_detail_id,
                    nominal,
                    no_referensi
                )
                VALUES (%s,%s,%s,%s,%s)
            """, (
                pembayaran_id,
                m["cara_bayar_keluar_id"],
                m.get("cara_bayar_keluar_detail_id"),
                m.get("nominal", 0),
                m.get("no_referensi")
            ))

        # =====================================================
        # 4️⃣ UPDATE TINDAKAN
        # =====================================================
        if data.get("tindakan_ids"):
            cur.execute("""
                UPDATE kunjungan_detail
                SET pembayaran_kunjungan_id = %s
                WHERE kunjungan_detail_id = ANY(%s)
                  AND pembayaran_kunjungan_id IS NULL
            """, (pembayaran_id, data["tindakan_ids"]))

        # =====================================================
        # 5️⃣ UPDATE OBAT
        # =====================================================
        if data.get("obat_ids"):
            cur.execute("""
                UPDATE obat_penjualan_trx
                SET pembayaran_kunjungan_id = %s
                WHERE obat_penjualan_id = ANY(%s)
                  AND pembayaran_kunjungan_id IS NULL
            """, (pembayaran_id, data["obat_ids"]))

        # =====================================================
        # 6️⃣ HITUNG SISA TAGIHAN (SERVER SIDE)
        # =====================================================
        cur.execute("""
            SELECT
                GREATEST(
                    (
                        COALESCE(t.total_tindakan, 0)
                      + COALESCE(o.total_obat, 0)
                      + COALESCE(pb.total_pembulatan, 0) - COALESCE(pb.total_diskon, 0)   -- ✅ POTONG DISKON
                    )
                    - COALESCE(pb.total_pembayaran, 0),
                    0
                ) AS sisa_tagihan
            FROM kunjungan_trx k

            LEFT JOIN (
                SELECT kunjungan_id, SUM(subtotal) AS total_tindakan
                FROM kunjungan_detail
                GROUP BY kunjungan_id
            ) t ON t.kunjungan_id = k.kunjungan_id

            LEFT JOIN (
                SELECT et.kunjungan_id, SUM(op.grand_total) AS total_obat
                FROM eresep_trx et
                JOIN obat_penjualan_trx op
                    ON op.obat_penjualan_id = et.obat_penjualan_id
                GROUP BY et.kunjungan_id
            ) o ON o.kunjungan_id = k.kunjungan_id

            LEFT JOIN (
                SELECT
                    kunjungan_id,
                    SUM(total_dibayar) AS total_pembayaran,
                    SUM(pembulatan) AS total_pembulatan,
                    SUM(diskon_pelayanan) AS total_diskon
                FROM pembayaran_kunjungan_trx
                GROUP BY kunjungan_id
            ) pb ON pb.kunjungan_id = k.kunjungan_id

            WHERE k.kunjungan_id = %s
        """, (kunjungan_id,))

        sisa_tagihan = cur.fetchone()[0] or 0

        # =====================================================
        # 7️⃣ JIKA LUNAS → UPDATE STATUS ANTRIAN
        # =====================================================
        if sisa_tagihan == 0:
            cur.execute("""
                UPDATE kunjungan_trx
                SET status_antrian = 'LUNAS',
                    updated_at = NOW()
                WHERE kunjungan_id = %s
            """, (kunjungan_id,))

        conn.commit()

        return jsonify({
            "status": "success",
            "no_pembayaran": no_pembayaran,
            "sisa_tagihan": float(sisa_tagihan)
        })

    except Exception as e:
        if conn:
            conn.rollback()
        print("🔥 ERROR SIMPAN PEMBAYARAN:", e)
        return jsonify({
            "status": "error",
            "message": str(e)
        }), 500

@pembayaran_tagihan_pasien_api.route(
    "/jumlah-pembayaran/<int:kunjungan_id>",
    methods=["GET"]
)
def get_jumlah_pembayaran(kunjungan_id):
    try:
        conn = get_db()
        cur = conn.cursor()

        cur.execute("""
            SELECT COALESCE(SUM(total_dibayar + pembulatan), 0)
            FROM pembayaran_kunjungan_trx
            WHERE kunjungan_id = %s
        """, (kunjungan_id,))

        total = cur.fetchone()[0] or 0

        cur.close()
        conn.close()

        return jsonify({
            "kunjungan_id": kunjungan_id,
            "jumlah_pembayaran": float(total)
        })

    except Exception as e:
        print("🔥 ERROR JUMLAH PEMBAYARAN:", e)
        return jsonify({
            "status": "error",
            "message": str(e)
        }), 500
@pembayaran_tagihan_pasien_api.route(
    "/pembayaran-detail/<int:kunjungan_id>",
    methods=["GET"]
)
def pembayaran_detail(kunjungan_id):
    try:
        conn = get_db()
        cur = conn.cursor()

        # =========================
        # HEADER PEMBAYARAN (BISA LEBIH DARI 1)
        # =========================
        cur.execute("""
            SELECT
                pembayaran_kunjungan_id,
                no_pembayaran,
                created_at,
                total_tindakan,        -- ✅ TAMBAH
                total_obat,            -- ✅ TAMBAH
                diskon_pelayanan,
                pembulatan,
                total_dibayar
            FROM pembayaran_kunjungan_trx
            WHERE kunjungan_id = %s
            ORDER BY created_at
        """, (kunjungan_id,))

        pembayaran_rows = cur.fetchall()
        hasil = []

        for p in pembayaran_rows:
            pembayaran_id = p[0]

            # =========================
            # TINDAKAN (DETAIL SESUNGGUHNYA)
            # =========================
            cur.execute("""
                SELECT
                    tm.tindakan_nama,
                    kd.jumlah,
                    kd.harga,
                    kd.subtotal
                FROM kunjungan_detail kd
                JOIN tindakan_mst tm
                    ON tm.tindakan_id = kd.tindakan_id
                WHERE kd.pembayaran_kunjungan_id = %s
                ORDER BY kd.kunjungan_detail_id
            """, (pembayaran_id,))

            tindakan = [
                {
                    "nama": r[0],
                    "jumlah": r[1],
                    "harga": float(r[2]),
                    "subtotal": float(r[3])
                }
                for r in cur.fetchall()
            ]

            # =========================
            # OBAT (DETAIL PER ITEM)
            # =========================
            cur.execute("""
                SELECT
                    om.nama_obat,
                    opd.qty_dilayani,
                    opd.hpp_avg,          -- 🔥 harga satuan
                    opd.diskon_rp,        -- 🔥 diskon rupiah
                    opd.ppn_rp,           -- 🔥 ppn rupiah
                    opd.harga_jual,
                    opd.subtotal
                FROM obat_penjualan_trx op
                JOIN obat_penjualan_detail opd
                    ON opd.obat_penjualan_id = op.obat_penjualan_id
                JOIN obat_mst om
                    ON om.obat_id = opd.obat_id
                WHERE op.pembayaran_kunjungan_id = %s
                ORDER BY opd.obat_penjualan_detail_id
            """, (pembayaran_id,))

            obat = [
                {
                    "nama": r[0],
                    "qty": r[1],
                    "harga_satuan": float(r[2]),   # hpp_avg
                    "diskon_rp": float(r[3]),
                    "ppn_rp": float(r[4]),
                    "harga": float(r[5]),
                    "subtotal": float(r[6])
                }
                for r in cur.fetchall()
            ]

            # =========================
            # METODE BAYAR
            # =========================
            cur.execute("""
                SELECT
                    cbk.cara_bayar_keluar_nama,
                    COALESCE(cbkd.channel_nama, '-') AS channel,
                    m.nominal
                FROM pembayaran_kunjungan_metode_trx m
                JOIN cara_bayar_keluar_mst cbk
                    ON cbk.cara_bayar_keluar_id = m.cara_bayar_keluar_id
                LEFT JOIN cara_bayar_keluar_detail cbkd
                    ON cbkd.cara_bayar_keluar_detail_id = m.cara_bayar_keluar_detail_id
                WHERE m.pembayaran_kunjungan_id = %s
            """, (pembayaran_id,))

            metode = [
                {
                    "nama": r[0],
                    "channel": r[1],
                    "nominal": float(r[2])
                }
                for r in cur.fetchall()
            ]

            hasil.append({
                "no_pembayaran": p[1],
                "tanggal": p[2].strftime("%Y-%m-%d %H:%M"),
                "total_tindakan": float(p[3] or 0),
                "total_obat": float(p[4] or 0),
                "diskon": float(p[5] or 0),
                "pembulatan": float(p[6] or 0),
                "total_dibayar": float(p[7] or 0),
                "tindakan": tindakan,
                "obat": obat,
                "metode": metode
            })

        cur.close()
        conn.close()
        return jsonify(hasil)

    except Exception as e:
        print("🔥 ERROR DETAIL PEMBAYARAN:", e)
        return jsonify({
            "status": "error",
            "message": str(e)
        }), 500

