from flask import Blueprint, request, jsonify, session
from extensions.db import get_db

eresep_save_api = Blueprint(
    "eresep_save_api",
    __name__,
    url_prefix="/api/apotek/eresep"
)

@eresep_save_api.route("/simpan", methods=["POST"])
def simpan_penjualan_eresep():

    if "users_id" not in session:
        return jsonify(success=False, message="Session habis"), 401

    payload = request.json or {}
    header = payload.get("header")
    items  = payload.get("items", [])

    if not header or not items:
        return jsonify(success=False, message="Data tidak lengkap"), 400

    db = get_db()
    cur = db.cursor()

    try:
        # ================================
        # GENERATE NO PENJUALAN
        # ================================
        cur.execute("SELECT generate_no_penjualan()")
        no_penjualan = cur.fetchone()[0]

        # ================================
        # INSERT HEADER
        # ================================
        cur.execute("""
            INSERT INTO obat_penjualan_trx (
                eresep_id,
                ruangan_farmasi_id,
                no_penjualan,
                tanggal_penjualan,
                pasien_id,
                dokter_id,
                users_id,
                total_subtotal,
                total_diskon,
                total_ppn,
                grand_total,
                keterangan
            )
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
            RETURNING obat_penjualan_id
        """, (
            header["eresep_id"],
            header["ruangan_farmasi_id"],
            no_penjualan,
            header["tanggal_penjualan"],
            header["pasien_id"],
            header["dokter_id"],
            session["users_id"],
            header["total_subtotal"],
            header["total_diskon"],
            header["total_ppn"],
            header["grand_total"],
            header.get("keterangan")
        ))

        obat_penjualan_id = cur.fetchone()[0]

        # ================================
        # INSERT DETAIL (NON-RACIKAN & RACIKAN)
        # ================================
        for row in items:
            cur.execute("""
                INSERT INTO obat_penjualan_detail (
                    obat_penjualan_id,
                    eresep_detail_id,
                    obat_id,

                    qty_resep,
                    qty_dilayani,
                    hpp_avg,
                    harga_jual,

                    diskon_persen,
                    diskon_rp,
                    ppn_persen,
                    ppn_rp,
                    subtotal,
                    signa,

                    is_racikan,
                    racikan_group_id,
                    nama_racikan,
                    kekuatan_total,
                    satuan_kekuatan,
                    qty_diminta_racikan
                )
                VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
            """, (
                obat_penjualan_id,
                row.get("eresep_detail_id"),
                row.get("obat_id"),

                row.get("qty_resep"),
                row.get("qty_dilayani"),
                row.get("harga_satuan"),   # hpp_avg (sementara dari UI)
                row.get("harga_jual"),

                row.get("diskon_persen"),
                row.get("diskon_rp"),
                row.get("ppn_persen"),
                row.get("ppn_rp"),
                row.get("subtotal"),
                row.get("signa"),

                row.get("is_racikan", False),
                row.get("racikan_group_id"),
                row.get("nama_racikan"),
                row.get("kekuatan_total"),
                row.get("satuan_kekuatan"),
                row.get("qty_diminta_racikan")
            ))

        # ================================
        # UPDATE STATUS E-RESEP
        # ================================
        cur.execute("""
            UPDATE eresep_trx
            SET status_antrian = 'SEDANG DI KERJAKAN',
                obat_penjualan_id = %s
            WHERE eresep_id = %s
        """, (obat_penjualan_id, header["eresep_id"]))

        db.commit()

        return jsonify(
            success=True,
            message="Penjualan resep berhasil disimpan",
            obat_penjualan_id=obat_penjualan_id,
            no_penjualan=no_penjualan
        )

    except Exception as e:
        db.rollback()
        print("ERROR SIMPAN ERESEP:", e)
        return jsonify(success=False, message=str(e)), 500

    finally:
        cur.close()

