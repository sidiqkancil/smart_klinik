from flask import Blueprint, request, jsonify
from extensions.db import get_db

tarif = Blueprint("tarif", __name__)

# =========================
# GET LIST TINDAKAN BY KUNJUNGAN
# =========================
@tarif.route("/api/klinik/tarif", methods=["GET"])
def get_tarif_tindakan():
    kunjungan_id = request.args.get("kunjungan_id")
    keyword = request.args.get("q", "").strip().lower()

    if not kunjungan_id:
        return jsonify([])

    conn = get_db()
    cur = conn.cursor()

    # 🔥 Sekarang ambil tarif_tindakan_id bukan SUM komponen
    query = """
        SELECT 
            t.tindakan_id,
            t.tindakan_nama,
            tt.tarif_tindakan_id,
            COALESCE(tt.tarif_total, 0) AS tarif_total
        FROM kunjungan_trx k
        JOIN ruangan_mst r ON r.ruangan_id = k.ruangan_id
        JOIN tindakan_ruangan_map trm ON trm.ruangan_id = r.ruangan_id
        JOIN tindakan_mst t ON t.tindakan_id = trm.tindakan_id
        JOIN tarif_tindakan_mst tt 
            ON tt.tindakan_id = t.tindakan_id
            AND tt.kelas_pelayanan_id = r.kelas_pelayanan_id
            AND tt.cara_bayar_id = k.cara_bayar_id
        WHERE k.kunjungan_id = %s
          AND LOWER(t.tindakan_nama) LIKE %s
        ORDER BY t.tindakan_nama
        LIMIT 20
    """

    cur.execute(query, (kunjungan_id, f"%{keyword}%"))
    rows = cur.fetchall()

    hasil = []

    for r in rows:
        tindakan_id = r[0]
        tarif_tindakan_id = r[2]

        # 🔥 Load komponen lengkap
        cur.execute("""
            SELECT 
                ttk.komponen_tarif_id,
                ktm.nama_komponen,
                ttk.jumlah
            FROM tarif_tindakan_komponen ttk
            JOIN komponen_tarif_mst ktm ON ktm.komponen_tarif_id = ttk.komponen_tarif_id
            WHERE ttk.tarif_tindakan_id = %s
        """, (tarif_tindakan_id,))

        komponen = [
            {"komponen_id": k[0], "nama": k[1], "jumlah": float(k[2])}
            for k in cur.fetchall()
        ]

        hasil.append({
            "id": tindakan_id,
            "nama": r[1],
            "tarif": float(r[3]),
            "tarif_tindakan_id": tarif_tindakan_id,  # penting untuk insert
            "komponen": komponen                    # 🔥 wajib untuk insert detail
        })

    cur.close()
    conn.close()

    return jsonify(hasil)


# =========================
# SEARCH TINDAKAN (GENERAL)
# =========================
@tarif.route("/api/tindakan/search", methods=["GET"])
def search_tindakan():
    keyword = request.args.get("q", "").strip().lower()
    if not keyword:
        return jsonify([])

    conn = get_db()
    cur = conn.cursor()

    query = """
        SELECT 
            t.tindakan_id,
            t.tindakan_nama
        FROM tindakan_mst t
        WHERE LOWER(t.tindakan_nama) LIKE %s
        ORDER BY t.tindakan_nama
        LIMIT 20
    """

    cur.execute(query, (f"%{keyword}%",))
    rows = cur.fetchall()

    cur.close()
    conn.close()

    return jsonify([
        {"id": r[0], "nama": r[1]} 
        for r in rows
    ])

# =========================
# GET LIST LAB BY KUNJUNGAN
# =========================
@tarif.route("/api/klinik/tarif/lab", methods=["GET"])
def get_tarif_lab():
    kunjungan_id = request.args.get("kunjungan_id")
    keyword = request.args.get("q", "").strip().lower()

    if not kunjungan_id:
        return jsonify([])

    conn = get_db()
    cur = conn.cursor()

    query = """
        SELECT
            lp.lab_pemeriksaan_id,        -- 0
            lp.kode_pemeriksaan,          -- 1
            lp.nama_pemeriksaan,          -- 2

            lj.nama_jenis,                -- 3 (Kelompok Lab)

            t.tindakan_id,                -- 4
            t.tindakan_nama,              -- 5

            tt.tarif_tindakan_id,         -- 6
            COALESCE(tt.tarif_total, 0)   -- 7

        FROM kunjungan_trx k
        JOIN ruangan_mst r
            ON r.ruangan_id = k.ruangan_id

        JOIN lab_pemeriksaan_mst lp
            ON TRUE

        JOIN lab_jenis_pemeriksaan_mst lj
            ON lj.lab_jenis_pemeriksaan_id = lp.lab_jenis_pemeriksaan_id

        JOIN tindakan_mst t
            ON t.tindakan_id = lp.tindakan_id
           AND t.status = true

        JOIN tarif_tindakan_mst tt
            ON tt.tindakan_id = t.tindakan_id
           AND tt.kelas_pelayanan_id = 7      -- LAB
           AND tt.cara_bayar_id = k.cara_bayar_id
           AND tt.status = true

        WHERE k.kunjungan_id = %s
          AND (
              LOWER(lp.nama_pemeriksaan) LIKE %s
              OR LOWER(lp.kode_pemeriksaan) LIKE %s
          )

        ORDER BY lj.nama_jenis, lp.nama_pemeriksaan
        LIMIT 20
    """

    cur.execute(
        query,
        (
            kunjungan_id,
            f"%{keyword}%",
            f"%{keyword}%"
        )
    )

    rows = cur.fetchall()
    hasil = []

    for r in rows:
        tarif_tindakan_id = r[6]

        # ================= AMBIL KOMPONEN TARIF =================
        cur.execute("""
            SELECT 
                ttk.komponen_tarif_id,
                ktm.nama_komponen,
                ttk.jumlah
            FROM tarif_tindakan_komponen ttk
            JOIN komponen_tarif_mst ktm
              ON ktm.komponen_tarif_id = ttk.komponen_tarif_id
            WHERE ttk.tarif_tindakan_id = %s
        """, (tarif_tindakan_id,))

        komponen = [
            {
                "komponen_id": k[0],
                "nama": k[1],
                "jumlah": float(k[2])
            }
            for k in cur.fetchall()
        ]

        hasil.append({
            "pemeriksaan_lab_id": r[0],                     # lab_pemeriksaan_id  🔥 INI KUNCI
            "kode": r[1],                   # GDS / KOL / AU
            "nama": r[2],                   # Nama pemeriksaan
            "kelompok_lab": r[3],           # Kimia Klinik / Hematologi
            "tindakan_id": r[4],
            "tarif": float(r[7]),
            "tarif_tindakan_id": r[6],
            "komponen": komponen
        })

    cur.close()
    conn.close()

    return jsonify(hasil)


