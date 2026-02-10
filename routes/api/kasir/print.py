from flask import Blueprint, render_template, session
import psycopg2.extras
from extensions.db import get_db

print_kasir_bp = Blueprint(
    "print_kasir",
    __name__,
    url_prefix="/kasir"
)


@print_kasir_bp.route("/print-kwitansi/<string:no_pembayaran>")
def print_kwitansi(no_pembayaran):
    conn = get_db()
    cur = conn.cursor()

    # =========================
    # HEADER KWITANSI
    # =========================
    cur.execute("""
        SELECT
            pk.no_pembayaran,
            pk.created_at,
            p.nama_lengkap,
            p.no_rm,
            k.nomor_kunjungan,
            pk.total_dibayar,
            pk.pembulatan
        FROM pembayaran_kunjungan_trx pk
        JOIN kunjungan_trx k ON k.kunjungan_id = pk.kunjungan_id
        JOIN pasien_mst p ON p.pasien_id = k.pasien_id
        WHERE pk.no_pembayaran = %s
    """, (no_pembayaran,))

    header = cur.fetchone()
    if not header:
        return "Kwitansi tidak ditemukan", 404

    # =========================
    # METODE PEMBAYARAN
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
        WHERE m.pembayaran_kunjungan_id = (
            SELECT pembayaran_kunjungan_id
            FROM pembayaran_kunjungan_trx
            WHERE no_pembayaran = %s
        )
    """, (no_pembayaran,))

    metode = cur.fetchall()

    cur.close()
    conn.close()
    total_bayar = header[5]
    terbilang_text = terbilang(total_bayar) + " Rupiah"
    return render_template(
        "kasir/print_kwitansi.html",
        header=header,
        metode=metode,
        terbilang=terbilang_text
    )

def terbilang(n):
    angka = [
        "", "Satu", "Dua", "Tiga", "Empat", "Lima",
        "Enam", "Tujuh", "Delapan", "Sembilan",
        "Sepuluh", "Sebelas"
    ]

    n = int(n)

    if n < 12:
        return angka[n]
    elif n < 20:
        return terbilang(n - 10) + " Belas"
    elif n < 100:
        return terbilang(n // 10) + " Puluh " + terbilang(n % 10)
    elif n < 200:
        return "Seratus " + terbilang(n - 100)
    elif n < 1000:
        return terbilang(n // 100) + " Ratus " + terbilang(n % 100)
    elif n < 2000:
        return "Seribu " + terbilang(n - 1000)
    elif n < 1_000_000:
        return terbilang(n // 1000) + " Ribu " + terbilang(n % 1000)
    elif n < 1_000_000_000:
        return terbilang(n // 1_000_000) + " Juta " + terbilang(n % 1_000_000)
    else:
        return "Jumlah Terlalu Besar"
@print_kasir_bp.route("/print-rincian/<string:no_pembayaran>")
def print_rincian_tagihan(no_pembayaran):

    if not session.get("role_id"):
        return "Sesi habis", 401

    conn = get_db()
    cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)

    # =====================================================
    # 1️⃣ HEADER + PEMBAYARAN_ID
    # =====================================================
    cur.execute("""
        SELECT
            pk.pembayaran_kunjungan_id,
            pk.no_pembayaran,
            pk.created_at,
            k.nomor_kunjungan,
            p.no_rm,
            p.nama_lengkap,
            p.alamat,
            pj.penjamin_nama,
            cb.cara_bayar_nama,
            r.ruangan_nama
        FROM pembayaran_kunjungan_trx pk
        JOIN kunjungan_trx k ON k.kunjungan_id = pk.kunjungan_id
        JOIN pasien_mst p ON p.pasien_id = k.pasien_id
        JOIN penjamin_mst pj ON pj.penjamin_id = k.penjamin_id
        JOIN cara_bayar_mst cb ON cb.cara_bayar_id = k.cara_bayar_id
        JOIN ruangan_mst r ON r.ruangan_id = k.ruangan_id
        WHERE pk.no_pembayaran = %s
    """, (no_pembayaran,))

    header = cur.fetchone()
    if not header:
        return "Data pembayaran tidak ditemukan", 404

    pembayaran_id = header["pembayaran_kunjungan_id"]

    # =====================================================
    # 2️⃣ RINCIAN TAGIHAN (TINDAKAN DI ATAS)
    # =====================================================
    cur.execute("""
        SELECT *
        FROM (
            -- ============== TINDAKAN ==============
            SELECT
                1 AS sort_order,
                'TINDAKAN' AS kategori,
                tm.tindakan_nama AS uraian,
                TRIM(
                    COALESCE(d.gelar_depan || ' ', '') ||
                    d.nama_dokter ||
                    COALESCE(' ' || d.gelar_belakang, '')
                ) AS dokter,
                rm.ruangan_nama AS ruangan,
                kd.tanggal_tindakan AS tgl,
                kd.jumlah AS qty,
                kd.harga AS harga,
                kd.subtotal AS subtotal
            FROM kunjungan_detail kd
            JOIN tindakan_mst tm ON tm.tindakan_id = kd.tindakan_id
            LEFT JOIN dokter_mst d ON d.dokter_id = kd.dokter_id
            LEFT JOIN ruangan_mst rm ON rm.ruangan_id = kd.ruangan_id
            WHERE kd.pembayaran_kunjungan_id = %s

            UNION ALL

            -- ============== OBAT ==============
            SELECT
                2 AS sort_order,
                rf.ruangan_nama AS kategori,
                om.nama_obat AS uraian,
                TRIM(
                    COALESCE(d.gelar_depan || ' ', '') ||
                    d.nama_dokter ||
                    COALESCE(' ' || d.gelar_belakang, '')
                ) AS dokter,
                rf.ruangan_nama AS ruangan,
                ot.tanggal_penjualan AS tgl,
                opd.qty_dilayani AS qty,
                opd.harga_jual AS harga,
                opd.subtotal AS subtotal
            FROM obat_penjualan_trx ot
            JOIN obat_penjualan_detail opd
                ON opd.obat_penjualan_id = ot.obat_penjualan_id
            JOIN obat_mst om ON om.obat_id = opd.obat_id
            LEFT JOIN dokter_mst d ON d.dokter_id = ot.dokter_id
            LEFT JOIN ruangan_mst rf ON rf.ruangan_id = ot.ruangan_farmasi_id
            WHERE ot.pembayaran_kunjungan_id = %s
        ) x
        ORDER BY x.sort_order, x.tgl
    """, (pembayaran_id, pembayaran_id))

    rincian = cur.fetchall()

    # =====================================================
    # 3️⃣ TOTAL TAGIHAN
    # =====================================================
    total = sum(float(r["subtotal"] or 0) for r in rincian)

    cur.close()
    conn.close()

    # =====================================================
    # 4️⃣ RENDER
    # =====================================================
    return render_template(
        "kasir/print_rincian_tagihan.html",
        header=header,
        rincian=rincian,
        total=total
    )