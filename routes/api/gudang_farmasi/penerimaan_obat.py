from flask import Blueprint, jsonify, request, session
from extensions.db import get_db
from datetime import datetime

penerimaan_obat_api = Blueprint(
    "penerimaan_obat_api",
    __name__,
    url_prefix="/api/gudang_farmasi/penerimaan_obat"
)


# ==============================
# SEARCH SUPPLIER
# ==============================
@penerimaan_obat_api.route("/supplier/search")
def search_supplier():
    keyword = request.args.get("q", "")
    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT supplier_id, supplier_nama
        FROM supplier_mst
        WHERE status = TRUE
        AND supplier_nama ILIKE %s
        ORDER BY supplier_nama
        LIMIT 30
    """, (f"%{keyword}%",))

    rows = cur.fetchall()
    cur.close()
    conn.close()

    return jsonify([{"id": r[0], "text": r[1]} for r in rows])


# ==============================
# SEARCH OBAT
# ==============================
@penerimaan_obat_api.route("/obat/search")
def search_obat():
    keyword = request.args.get("q", "")
    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT 
            o.obat_id,
            o.kode_obat,
            o.nama_obat,
            o.konversi_satuan,
            sb.nama_satuan AS satuan_besar,
            sk.nama_satuan AS satuan_kecil
        FROM obat_mst o
        LEFT JOIN obat_satuan_mst sb ON o.satuan_besar_id = sb.obat_satuan_id
        LEFT JOIN obat_satuan_mst sk ON o.satuan_kecil_id = sk.obat_satuan_id
        WHERE o.status = TRUE
        AND (o.kode_obat ILIKE %s OR o.nama_obat ILIKE %s)
        ORDER BY o.nama_obat
        LIMIT 30
    """, (f"%{keyword}%", f"%{keyword}%"))

    rows = cur.fetchall()
    cur.close()
    conn.close()

    return jsonify([
        {
            "id": r[0],
            "kode": r[1],
            "nama": r[2],
            "isi_kemasan": r[3] or 1,
            "satuan_besar_nama": r[4] or "",
            "satuan_kecil_nama": r[5] or ""
        }
        for r in rows
    ])


# ==============================
# SAVE PENERIMAAN
# ==============================
@penerimaan_obat_api.route("/save", methods=["POST"])
def save_penerimaan():
    conn = get_db()
    cur = conn.cursor()

    try:
        data = request.json
        user_id = session.get("users_id")
        ruangan_id = 4  # Gudang Farmasi

        tanggal_masuk = datetime.strptime(data["tanggal_masuk"], "%Y-%m-%dT%H:%M")
        date_key = tanggal_masuk.strftime("%Y%m%d")

        # ==== Generate No Penerimaan berdasarkan tanggal input user ====
        cur.execute("""
            SELECT nomor_penerimaan
            FROM penerimaan_obat_trx
            WHERE to_char(tanggal_masuk,'YYYYMMDD') = %s
            ORDER BY nomor_penerimaan DESC
            LIMIT 1
        """, (date_key,))

        row = cur.fetchone()
        urut = int(row[0].split("-")[-1]) + 1 if row else 1
        nomor_penerimaan = f"GF-{date_key}-{urut:04d}"

        # === Insert Header ===
        cur.execute("""
            INSERT INTO penerimaan_obat_trx
            (nomor_penerimaan, supplier_id, nomor_faktur, keterangan,
             tanggal_masuk, ruangan_id, users_id)
            VALUES (%s,%s,%s,%s,%s,%s,%s)
            RETURNING penerimaan_id
        """, (
            nomor_penerimaan,
            data["supplier_id"],
            data.get("nomor_faktur"),
            data.get("keterangan"),
            tanggal_masuk,
            ruangan_id,
            user_id
        ))

        penerimaan_id = cur.fetchone()[0]

        # === Insert Detail & FIFO stok ===
        for d in data["detail"]:
            exp_date = datetime.strptime(d["exp_date"], "%Y-%m-%d").date()
            qty = d["qty"]
            harga = d["harga"]
            subtotal = d["subtotal"]

            if qty <= 0:
                continue

            hpp_unit = subtotal / qty

            # Insert Detail
            cur.execute("""
                INSERT INTO penerimaan_obat_detail
                (penerimaan_id, obat_id, nomor_batch, exp_date, qty_masuk,
                 harga_beli, harga_satuan, diskon_rp, ppn_rp, pph_rp, hpp, sub_total)
                VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
            """, (
                penerimaan_id, d["obat_id"], d["batch_no"], exp_date,
                qty, harga, harga, d["diskon_rp"], d["ppn_rp"],
                d["pph_rp"], hpp_unit, subtotal
            ))

            # FIFO batch stok
            cur.execute("""
                INSERT INTO obat_batch_stok
                (obat_id, nomor_batch, harga_beli, qty_masuk, qty_sisa,
                 tanggal_masuk, exp_date, ruangan_id, users_id, status)
                VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,TRUE)
            """, (
                d["obat_id"], d["batch_no"], hpp_unit,      # 🔥 gunakan HPP per unit,
                qty, qty, tanggal_masuk,
                exp_date, ruangan_id, user_id
            ))

        conn.commit()
        return jsonify({
            "status": "success",
            "message": "Data penerimaan tersimpan",
            "nomor_penerimaan": nomor_penerimaan
        })

    except Exception as e:
        conn.rollback()
        print("❌ ERROR Save:", e)
        return jsonify({"status": "error", "message": str(e)}), 500

    finally:
        cur.close()
        conn.close()


# ==============================
# LIST PENERIMAAN OBAT (WITH FILTER)
# ==============================
@penerimaan_obat_api.route("", methods=["GET"])
def list_penerimaan_obat():
    conn = get_db()
    cur = conn.cursor()

    try:
        # === ambil query param ===
        start = request.args.get("start")
        end   = request.args.get("end")
        q     = request.args.get("q")

        where = []
        params = []

        # === filter tanggal ===
        if start and end:
            where.append("DATE(p.tanggal_masuk) BETWEEN %s AND %s")
            params.extend([start, end])

        # === search (no penerimaan / supplier / no faktur) ===
        if q:
            where.append("""
                (
                    p.nomor_penerimaan ILIKE %s OR
                    s.supplier_nama ILIKE %s OR
                    p.nomor_faktur ILIKE %s
                )
            """)
            params.extend([f"%{q}%", f"%{q}%", f"%{q}%"])

        where_sql = ""
        if where:
            where_sql = "WHERE " + " AND ".join(where)

        # === QUERY UTAMA (DITAMBAH AGREGAT) ===
        sql = f"""
            SELECT
                p.penerimaan_id,
                p.nomor_penerimaan,
                p.tanggal_masuk,
                s.supplier_nama,
                p.nomor_faktur,

                COALESCE(SUM(d.harga_beli * d.qty_masuk), 0) AS total_harga,
                COALESCE(SUM(d.diskon_rp), 0)               AS total_diskon,
                COALESCE(SUM(d.ppn_rp), 0)                  AS total_ppn,
                COALESCE(SUM(d.pph_rp), 0)                  AS total_pph,
                COALESCE(SUM(d.hpp * d.qty_masuk), 0)       AS total_hpp,
                COALESCE(SUM(d.sub_total), 0)               AS total_nilai,

                u.username
            FROM penerimaan_obat_trx p
            JOIN supplier_mst s ON s.supplier_id = p.supplier_id
            JOIN users_mst u ON u.users_id = p.users_id
            LEFT JOIN penerimaan_obat_detail d
                ON d.penerimaan_id = p.penerimaan_id
            {where_sql}
            GROUP BY
                p.penerimaan_id,
                p.nomor_penerimaan,
                p.tanggal_masuk,
                s.supplier_nama,
                p.nomor_faktur,
                u.username
            ORDER BY p.tanggal_masuk DESC
        """

        cur.execute(sql, params)
        rows = cur.fetchall()

        data = []
        for r in rows:
            data.append({
                "penerimaan_id": r[0],
                "nomor_penerimaan": r[1],
                "tanggal_terima": r[2].strftime("%d-%m-%Y %H:%M"),
                "supplier": r[3],
                "nomor_faktur": r[4] or "",

                "total_harga": float(r[5]),
                "total_diskon": float(r[6]),
                "total_ppn": float(r[7]),
                "total_pph": float(r[8]),
                "total_hpp": float(r[9]),
                "total_nilai": float(r[10]),

                "user": r[11]
            })

        return jsonify({
            "status": "success",
            "data": data
        })

    except Exception as e:
        print("❌ ERROR List:", e)
        return jsonify({"status": "error", "message": str(e)}), 500

    finally:
        cur.close()
        conn.close()

