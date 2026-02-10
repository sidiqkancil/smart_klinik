from flask import Blueprint, jsonify, request, session
from extensions.db import get_db
from decimal import Decimal, ROUND_HALF_UP


eresep_api = Blueprint(
    "eresep_api",
    __name__,
    url_prefix="/api/apotek/eresep"
)

# ==============================
# AMBIL RUANGAN AKSES ROLE
# (SAMA PERSIS DENGAN MODUL KLINIK)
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

@eresep_api.route('/list', methods=['GET'])
def get_eresep_list():
    if "role_id" not in session:
        return jsonify({"success": True, "count": 0, "data": []})

    role_id = session["role_id"]
    akses_ruangan = get_ruangan_access(role_id)

    # kalau role tidak punya akses ruangan → kosong
    if not akses_ruangan:
        return jsonify({"success": True, "count": 0, "data": []})

    db = get_db()
    cursor = db.cursor()

    start_date = request.args.get('start_date')
    end_date   = request.args.get('end_date')
    status     = request.args.get('status')
    search     = request.args.get('search')

    # 🔥 TAMBAHAN SORT NO ANTRIAN (AMAN)
    sort_antrian = request.args.get("sort_antrian", "asc").lower()
    if sort_antrian not in ("asc", "desc"):
        sort_antrian = "asc"

    query = """
        SELECT 
            e.eresep_id,
            TO_CHAR(e.tanggal_eresep, 'YYYY-MM-DD HH24:MI') AS tanggal,
            k.nomor_kunjungan,
            p.no_rm,
            p.nama_lengkap,
            TRIM(
                COALESCE(d.gelar_depan || ' ', '') ||
                d.nama_dokter ||
                COALESCE(' ' || d.gelar_belakang, '')
            ) AS dokter,
            e.no_antrian,
            e.status_antrian,
            r.ruangan_nama,
            r2.ruangan_nama AS ruangan_tujuan,
            e.nomor_eresep,
            e.ruangan_tujuan_id,
            p.pasien_id,
            d.dokter_id
        FROM eresep_trx e
        LEFT JOIN pasien_mst p ON p.pasien_id = e.pasien_id
        LEFT JOIN dokter_mst d ON d.dokter_id = e.dokter_id
        LEFT JOIN kunjungan_trx k ON k.kunjungan_id = e.kunjungan_id
        LEFT JOIN ruangan_mst r ON r.ruangan_id = e.ruangan_asal_id
        LEFT JOIN ruangan_mst r2 ON r2.ruangan_id = e.ruangan_tujuan_id
        WHERE e.ruangan_tujuan_id = ANY(%s)
    """

    params = [akses_ruangan]

    if start_date and end_date:
        query += " AND DATE(e.tanggal_eresep) BETWEEN %s AND %s"
        params.extend([start_date, end_date])

    if status:
        query += " AND e.status_antrian = %s"
        params.append(status)

    if search:
        like = f"%{search}%"
        query += " AND (p.no_rm ILIKE %s OR p.nama_lengkap ILIKE %s)"
        params.extend([like, like])

    # 🔥 INI SAJA YANG BERUBAH DI QUERY
    query += f"""
        ORDER BY
            e.no_antrian {sort_antrian.upper()},
            e.tanggal_eresep DESC
    """

    cursor.execute(query, tuple(params))
    rows = cursor.fetchall()
    cursor.close()

    data = [
        {
            "eresep_id": r[0],
            "tanggal": r[1],
            "no_kunjungan": r[2],
            "no_rm": r[3],
            "nama_pasien": r[4],
            "dokter": r[5],
            "no_antrian": r[6],
            "status": r[7],
            "ruangan": r[8],
            "ruangantujuan": r[9],
            "nomoreresep": r[10],
            "ruangan_tujuan_id": r[11],
            "pasien_id": r[12],
            "dokter_id": r[13]
        }
        for r in rows
    ]

    return jsonify({
        "success": True,
        "count": len(data),
        "data": data
    })


@eresep_api.route("/<int:eresep_id>/detail", methods=["GET"])
def get_eresep_detail(eresep_id):
    cur = get_db().cursor()

    cur.execute("""
        SELECT
            d.detail_id,
            d.obat_id,
            o.nama_obat,
            d.qty_diminta,

            -- total stok aktif (FIFO base)
            COALESCE(SUM(bs.qty_sisa), 0) AS stok,

            cf.markup_persen,
            cf.ppn_persen,

            d.signa
        FROM eresep_detail d
        JOIN obat_mst o
            ON o.obat_id = d.obat_id
        JOIN eresep_trx e
            ON e.eresep_id = d.eresep_id
        LEFT JOIN obat_batch_stok bs
            ON bs.obat_id = d.obat_id
           AND bs.ruangan_id = e.ruangan_tujuan_id
           AND bs.status = true
           AND bs.qty_sisa > 0
        CROSS JOIN config_farmasi cf
        WHERE d.eresep_id = %s
                and is_racikan = false
        GROUP BY
            d.detail_id,
            d.obat_id,
            o.nama_obat,
            d.qty_diminta,
            d.signa,
            cf.markup_persen,
            cf.ppn_persen
        ORDER BY d.detail_id
    """, (eresep_id,))

    rows = cur.fetchall()
    cur.close()

    data = []
    for r in rows:
        data.append({
            "detail_id": r[0],
            "obat_id": r[1],
            "nama_obat": r[2],
            "qty_resep": float(r[3]),
            "stok": float(r[4]),
            "markup_persen": float(r[5]),
            "ppn_persen": float(r[6]),
            "signa": r[7]
        })

    return jsonify({
        "success": True,
        "data": data
    })

@eresep_api.route("/hitung-harga", methods=["POST"])
def hitung_harga_fifo():
    data = request.json or {}

    obat_id    = data.get("obat_id")
    ruangan_id = data.get("ruangan_id")
    qty_fifo   = Decimal(str(data.get("qty", 0)))

    if not obat_id or not ruangan_id or qty_fifo <= 0:
        return jsonify({
            "success": False,
            "message": "Parameter tidak valid"
        })

    db = get_db()
    cur = db.cursor()

    try:
        # CONFIG FARMASI
        cur.execute("""
            SELECT markup_persen, ppn_persen
            FROM config_farmasi
            ORDER BY config_farmasi_id DESC
            LIMIT 1
        """)
        markup, ppn = cur.fetchone()

        markup = Decimal(str(markup))
        ppn    = Decimal(str(ppn))

        # FIFO STOK
        cur.execute("""
            SELECT qty_sisa, harga_beli
            FROM obat_batch_stok
            WHERE obat_id = %s
              AND ruangan_id = %s
              AND status = true
              AND qty_sisa > 0
            ORDER BY exp_date, tanggal_masuk ASC
        """, (obat_id, ruangan_id))

        rows = cur.fetchall()

        sisa = qty_fifo
        total_hpp = Decimal("0")

        for qty_sisa, harga_beli in rows:
            if sisa <= 0:
                break

            ambil = min(Decimal(str(qty_sisa)), sisa)
            total_hpp += ambil * Decimal(str(harga_beli))
            sisa -= ambil

        if total_hpp <= 0:
            return jsonify({
                "success": False,
                "message": "Stok tidak cukup"
            })

        # HITUNG HARGA (TOTAL-BASED)
        total_jual = total_hpp * (Decimal("1") + markup / 100)
        ppn_rp     = total_jual * (ppn / 100)
        subtotal   = total_jual + ppn_rp

        return jsonify({
            "success": True,
            "obat_id": obat_id,
            "ruangan_id": ruangan_id,
            "qty": float(qty_fifo),

            "harga": float(total_jual.quantize(Decimal("0.01"), ROUND_HALF_UP)),
            "ppn_rp": float(ppn_rp.quantize(Decimal("0.01"), ROUND_HALF_UP)),
            "subtotal": float(subtotal.quantize(Decimal("0.01"), ROUND_HALF_UP))
        })

    finally:
        cur.close()



@eresep_api.route("/hitung-harga-racikan", methods=["POST"])
def hitung_harga_fifo_racikan():
    data = request.json or {}

    obat_id    = data.get("obat_id")
    ruangan_id = data.get("ruangan_id")
    qty_fifo   = Decimal(str(data.get("qty_racikan", 0)))

    if not obat_id or not ruangan_id or qty_fifo <= 0:
        return jsonify({
            "success": False,
            "message": "Parameter tidak valid"
        })

    db = get_db()
    cur = db.cursor()

    try:
        # ==============================
        # CONFIG FARMASI
        # ==============================
        cur.execute("""
            SELECT markup_persen, ppn_persen
            FROM config_farmasi
            ORDER BY config_farmasi_id DESC
            LIMIT 1
        """)
        markup, ppn = cur.fetchone()

        markup = Decimal(str(markup))
        ppn    = Decimal(str(ppn))

        # ==============================
        # FIFO STOK (PROPORSIONAL)
        # ==============================
        cur.execute("""
            SELECT qty_sisa, harga_beli
            FROM obat_batch_stok
            WHERE obat_id = %s
              AND ruangan_id = %s
              AND status = true
              AND qty_sisa > 0
            ORDER BY exp_date, tanggal_masuk ASC
        """, (obat_id, ruangan_id))

        rows = cur.fetchall()

        sisa = qty_fifo
        total_hpp = Decimal("0")

        for qty_sisa, harga_beli in rows:
            if sisa <= 0:
                break

            ambil = min(Decimal(str(qty_sisa)), sisa)
            total_hpp += ambil * Decimal(str(harga_beli))
            sisa -= ambil

        if total_hpp <= 0:
            return jsonify({
                "success": False,
                "message": "Stok tidak cukup"
            })

        # ==============================
        # HITUNG HARGA (TOTAL-BASED)
        # ==============================
        total_jual = total_hpp * (Decimal("1") + markup / 100)
        ppn_rp     = total_jual * (ppn / 100)
        subtotal   = total_jual + ppn_rp

        return jsonify({
            "success": True,
            "obat_id": obat_id,
            "ruangan_id": ruangan_id,
            "qty_racikan": float(qty_fifo),

            "harga": float(total_jual.quantize(Decimal("0.01"), ROUND_HALF_UP)),
            "ppn_rp": float(ppn_rp.quantize(Decimal("0.01"), ROUND_HALF_UP)),
            "subtotal": float(subtotal.quantize(Decimal("0.01"), ROUND_HALF_UP))
        })

    finally:
        cur.close()




@eresep_api.route("/obat/search", methods=["GET"])
def search_obat_eresep():
    keyword = request.args.get("q", "").strip()
    ruangan_id = request.args.get("ruangan_id", type=int)

    if not keyword or not ruangan_id:
        return jsonify([])

    db = get_db()
    cur = db.cursor()

    cur.execute("""
        SELECT 
            o.obat_id,
            o.nama_obat,
            COALESCE(SUM(bs.qty_sisa), 0) AS stok
        FROM obat_mst o
        LEFT JOIN obat_batch_stok bs
            ON bs.obat_id = o.obat_id
           AND bs.ruangan_id = %s
           AND bs.status = true
           AND bs.qty_sisa > 0
        WHERE o.nama_obat ILIKE %s
        GROUP BY o.obat_id, o.nama_obat
        ORDER BY o.nama_obat
        LIMIT 20
    """, (ruangan_id, f"%{keyword}%"))

    rows = cur.fetchall()
    cur.close()

    return jsonify([
        {
            "id": r[0],
            "nama": r[1],
            "stok": int(r[2])
        }
        for r in rows
    ])

@eresep_api.route("/obat/stok", methods=["GET"])
def get_stok_obat_fifo():
    obat_id    = request.args.get("obat_id", type=int)
    ruangan_id = request.args.get("ruangan_id", type=int)

    if not obat_id or not ruangan_id:
        return jsonify({
            "success": False,
            "message": "Parameter tidak lengkap"
        }), 400

    db = get_db()
    cur = db.cursor()

    cur.execute("""
        SELECT COALESCE(SUM(qty_sisa), 0)
        FROM obat_batch_stok
        WHERE obat_id = %s
          AND ruangan_id = %s
          AND status = true
          AND qty_sisa > 0
    """, (obat_id, ruangan_id))

    stok = cur.fetchone()[0] or 0
    cur.close()

    return jsonify({
        "success": True,
        "obat_id": obat_id,
        "ruangan_id": ruangan_id,
        "stok": int(stok)
    })

@eresep_api.route("/<int:eresep_id>/racikan", methods=["GET"])
def get_eresep_racikan_detail(eresep_id):
    db = get_db()
    cur = db.cursor()

    cur.execute("""
        SELECT
            d.racikan_group_id,
            UPPER(COALESCE(d.nama_racikan, 'RACIKAN')) AS nama_racikan,
            d.qty_diminta_racikan,
            d.signa,

            o.obat_id,                     -- ⬅️ PENTING (UNTUK FIFO)
            o.nama_obat,

            ROUND(d.qty_diminta::numeric, 2) AS qty_per_racikan,

            -- ⬇️ NILAI DARI POLI (TETAP DIPAKAI UNTUK TAMPIL AWAL)
            ROUND(d.kekuatan_total::numeric, 2) AS kekuatan_total,
            d.satuan_kekuatan,

            -- ⬇️ ACUAN HITUNG ULANG (DARI MASTER OBAT)
            o.kekuatan AS kekuatan_obat,
            o.satuan_kekuatan AS satuan_kekuatan_obat

        FROM eresep_detail d
        JOIN obat_mst o
            ON o.obat_id = d.obat_id
        WHERE d.eresep_id = %s
          AND d.is_racikan = true
        ORDER BY d.racikan_group_id, d.detail_id
    """, (eresep_id,))

    rows = cur.fetchall()
    cur.close()

    # ==============================
    # GROUPING RACIKAN
    # ==============================
    racikan_map = {}

    for r in rows:
        racikan_group_id = r[0]

        if racikan_group_id not in racikan_map:
            racikan_map[racikan_group_id] = {
                "racikan_group_id": racikan_group_id,
                "nama_racikan": r[1],
                "qty_racikan": float(r[2] or 0),
                "signa": r[3],
                "items": []
            }

        # ⬇️ STRING KEKUATAN LAMA (JANGAN DIHAPUS, BIAR UI LAMA TETAP JALAN)
        kekuatan_display = None
        if r[7] and r[8]:
            kekuatan_display = f"{r[7]} {r[8]}"

        racikan_map[racikan_group_id]["items"].append({
            "obat_id": r[4],
            "nama_obat": r[5],

            "qty_per_racikan": float(r[6] or 0),

            # =========================
            # FIELD LAMA (TETAP ADA)
            # =========================
            "kekuatan": kekuatan_display,

            # =========================
            # FIELD BARU (ACUAN HITUNG ULANG)
            # =========================
            "kekuatan_total": float(r[7] or 0),              # hasil poli
            "satuan_kekuatan": r[8],

            "kekuatan_obat": float(r[9] or 0),               # dari obat_mst
            "satuan_kekuatan_obat": r[10]
        })

    return jsonify({
        "success": True,
        "racikan": list(racikan_map.values())
    })


