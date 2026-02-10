from flask import Blueprint, render_template, session
from extensions.db import get_db
import psycopg2.extras

# Nama blueprint disamakan dengan nama file
rincian_tagihan_bp = Blueprint('rincian_tagihan', __name__)

@rincian_tagihan_bp.route('/api/kasir/rincian_tagihan/<int:kunjungan_id>')
def cetak_rincian(kunjungan_id):
    try:
        # 1. Validasi Sesi
        if not session.get('role_id'):
            return "Sesi habis, silakan login ulang.", 401

        conn = get_db()
        # Menggunakan DictCursor agar data bisa diakses dengan nama kolom di HTML
        cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)

        # ---------------------------------------------------------
        # QUERY 1: HEADER (Identitas Pasien & Kunjungan)
        # ---------------------------------------------------------
        query_header = """
            SELECT 
                k.nomor_kunjungan as no_daftar,
                p.no_rm,
                p.nama_lengkap,
                p.alamat,
                pj.penjamin_nama as penjamin,
                cb.cara_bayar_nama as cara_bayar,
                r.ruangan_nama as ruangan,
                k.tanggal_kunjungan as tgl_daftar,
                'BELUM BAYAR' as no_pembayaran
            FROM kunjungan_trx k
            JOIN pasien_mst p ON k.pasien_id = p.pasien_id
            JOIN penjamin_mst pj ON k.penjamin_id = pj.penjamin_id
            JOIN cara_bayar_mst cb ON k.cara_bayar_id = cb.cara_bayar_id
            JOIN ruangan_mst r ON k.ruangan_id = r.ruangan_id
            WHERE k.kunjungan_id = %s
        """
        cur.execute(query_header, (kunjungan_id,))
        header = cur.fetchone()

        if not header:
            return "Data kunjungan tidak ditemukan.", 404

        # ---------------------------------------------------------
        # QUERY 2: DETAIL (Tindakan & Apotek)
        # ---------------------------------------------------------
        query_combined_details = """
            -- BAGIAN 1: TINDAKAN
            SELECT 
                'Tindakan' as kategori,
                tm.tindakan_nama as uraian,
                TRIM(
                    COALESCE(dm.gelar_depan || ' ', '') ||
                    dm.nama_dokter ||
                    COALESCE(' ' || dm.gelar_belakang, '')
                ) AS dokter,
                rm.ruangan_nama as ruangan,
                kd.tanggal_tindakan as tgl,
                kd.jumlah as qty,
                kd.harga as harga,
                (kd.jumlah * kd.harga) as subtotal
            FROM kunjungan_detail kd
            JOIN tindakan_mst tm ON kd.tindakan_id = tm.tindakan_id
            LEFT JOIN dokter_mst dm ON kd.dokter_id = dm.dokter_id
            LEFT JOIN ruangan_mst rm ON kd.ruangan_id = rm.ruangan_id
            WHERE kd.kunjungan_id = %s

            UNION ALL

            -- BAGIAN 2: APOTEK
            SELECT 
                rf.ruangan_nama as kategori,
                om.nama_obat as uraian,
                TRIM(
                    COALESCE(d.gelar_depan || ' ', '') ||
                    d.nama_dokter ||
                    COALESCE(' ' || d.gelar_belakang, '')
                ) AS dokter,
                rf.ruangan_nama as ruangan,
                ot.tanggal_penjualan as tgl,
                od.qty as qty,
                sum(od.hpp_avg+od.ppn_rp) as harga,
                od.subtotal as subtotal
            FROM obat_penjualan_detail od
            JOIN obat_penjualan_trx ot ON od.obat_penjualan_id = ot.obat_penjualan_id
            join eresep_trx et on et.obat_penjualan_id = ot.obat_penjualan_id
            JOIN obat_mst om ON od.obat_id = om.obat_id
            LEFT JOIN dokter_mst d ON d.dokter_id = ot.dokter_id
            LEFT JOIN ruangan_mst rf ON ot.ruangan_farmasi_id = rf.ruangan_id
            WHERE et.kunjungan_id = %s

            group by om.nama_obat,d.nama_dokter,d.gelar_depan,d.gelar_belakang,rf.ruangan_nama,ot.tanggal_penjualan,od.qty,od.subtotal, rf.ruangan_nama
            ORDER BY kategori DESC, tgl ASC
            
        """
        # Pastikan kunjungan_id dikirim dua kali untuk kedua bagian query
        cur.execute(query_combined_details, (kunjungan_id, kunjungan_id))
        details = cur.fetchall()
    
        # 3. Hitung Total (Konversi ke float untuk menghindari error format di Jinja2)
        total_tagihan = sum(float(item['subtotal'] or 0) for item in details)

        cur.close()
        conn.close()

        # Tambahkan baris ini untuk cek di terminal laptop Anda
        print(f"JUMLAH DATA DITEMUKAN: {len(details)}")
        for i, row in enumerate(details):
            print(f"Baris {i+1}: {row['kategori']} - {row['uraian']}")

        # 4. Render ke Template
        return render_template('kasir/pembayaran_tagihan_pasien/rincian_tagihan.html',
                               header=header,
                               rincian_layanan=details,
                               total_tagihan=total_tagihan)

    except Exception as e:
        print(f"🔥 Error Rincian Tagihan: {str(e)}")
        return f"Terjadi kesalahan sistem: {str(e)}", 500