# routes/api/pendaftaran/pendaftaran_kunjungan_api.py
from flask import Blueprint, jsonify, request, session, render_template
from extensions.db import get_db

kunjungan_pasien_api = Blueprint(
    "kunjungan_pasien_api",
    __name__,
    url_prefix="/api/pendaftaran/kunjungan_pasien"
)
@kunjungan_pasien_api.route("/")
def index():
    # TODO: ganti ini dengan mekanisme permission mas sendiri
    # misalnya get_permissions_from_role('kunjungan_pasien')
    permissions = type("Perm", (), {
        "can_view": True,
        "can_add": False,
        "can_edit": False,
        "can_delete": True
    })()

    today = date.today().strftime("%Y-%m-%d")

    return render_template(
        "pendaftaran/kunjungan_pasien/kunjungan_pasien.html",
        permissions=permissions,
        today=today
    )

@kunjungan_pasien_api.route("/list", methods=["GET"])
def list_kunjungan():
    try:
        conn = get_db()
        cur = conn.cursor()

        start     = request.args.get("start_date")
        end       = request.args.get("end_date")
        search    = request.args.get("search", "").strip()
        instalasi = request.args.get("instalasi")
        ruangan   = request.args.get("ruangan")
        dokter    = request.args.get("dokter")
        penjamin  = request.args.get("penjamin")

        if not start or not end:
            from datetime import date
            today = date.today().strftime("%Y-%m-%d")
            start = start or today
            end   = end or today

        params = [start, end]
        filters = []

        # FILTER SEARCH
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

        # FILTER INSTALASI
        if instalasi:
            filters.append("r.instalasi_id = %s")
            params.append(instalasi)

        # FILTER RUANGAN
        if ruangan:
            filters.append("r.ruangan_id = %s")
            params.append(ruangan)

        # FILTER DOKTER
        if dokter:
            filters.append("d.dokter_id = %s")
            params.append(dokter)

        # FILTER PENJAMIN
        if penjamin:
            filters.append("pen.penjamin_id = %s")
            params.append(penjamin)

        filter_sql = ""
        if filters:
            filter_sql = " AND " + " AND ".join(filters)

        cur.execute(f"""
            SELECT
    k.kunjungan_id,
    k.nomor_kunjungan,
    p.pasien_id,
    p.no_rm,
    p.nama_lengkap,
    r.ruangan_nama,
    TRIM(
        COALESCE(d.gelar_depan || ' ', '') ||
        d.nama_dokter ||
        COALESCE(' ' || d.gelar_belakang, '')
    ) AS dokter_nama,
    COALESCE(pen.penjamin_nama, '-'),
    k.tanggal_kunjungan,
    COALESCE(k.status_pengunjung, '-'),
    COALESCE(k.status_antrian, '-')
            FROM kunjungan_trx k
            JOIN pasien_mst p ON p.pasien_id = k.pasien_id
            JOIN ruangan_mst r ON r.ruangan_id = k.ruangan_id
            LEFT JOIN dokter_mst d ON d.dokter_id = k.dokter_id
            LEFT JOIN penjamin_mst pen ON pen.penjamin_id = k.penjamin_id
            WHERE k.tanggal_kunjungan::date BETWEEN %s AND %s
            {filter_sql}
            ORDER BY k.kunjungan_id DESC
            LIMIT 500
        """, params)

        rows = cur.fetchall()
        cur.close()
        conn.close()

        hasil = [{
            "kunjungan_id": r[0],
    "nomor_kunjungan": r[1],
    "pasien_id": r[2],
    "no_rm": r[3],
    "nama_pasien": r[4],
    "ruangan": r[5],
    "dokter": r[6],
    "penjamin": r[7],
    "tanggal_kunjungan": r[8].strftime("%Y-%m-%d %H:%M") if r[8] else "-",
    "status_pengunjung": r[9],
    "status_antrian": r[10]
        } for r in rows]

        return jsonify(hasil)

    except Exception as e:
        print("\n🔥 ERROR API KUNJUNGAN:", e, "\n")
        return jsonify({"status": "error", "message": str(e)}), 500



@kunjungan_pasien_api.route("/batal", methods=["POST"])
def batal_kunjungan():
    data = request.json
    kunjungan_id = data.get("kunjungan_id")

    if not kunjungan_id:
        return jsonify({"status": "error", "message": "kunjungan_id wajib"}), 400

    conn = get_db()
    cur = conn.cursor()

    try:
        # SESUAIKAN DENGAN KEBIJAKAN MAS
        # kalau tidak mau soft delete, bisa DELETE FROM kunjungan_trx
        cur.execute("""
            UPDATE kunjungan_trx
            SET status_kunjungan = 'DIBATALKAN'
            WHERE kunjungan_id = %s
        """, (kunjungan_id,))

        conn.commit()
        return jsonify({"status": "success"})
    except Exception as e:
        conn.rollback()
        return jsonify({"status": "error", "message": str(e)}), 500
    finally:
        cur.close()
        conn.close()

@kunjungan_pasien_api.route("/filters", methods=["GET"])
def get_filters():
    try:
        conn = get_db()
        cur = conn.cursor()

        # Instalasi
        cur.execute("SELECT instalasi_id, instalasi_nama FROM instalasi_mst ORDER BY instalasi_nama")
        instalasi = [{"id": r[0], "nama": r[1]} for r in cur.fetchall()]

        # Ruangan
        cur.execute("SELECT ruangan_id, ruangan_nama FROM ruangan_mst ORDER BY ruangan_nama")
        ruangan = [{"id": r[0], "nama": r[1]} for r in cur.fetchall()]

        # Dokter
        cur.execute("""
            SELECT dokter_id,
            TRIM(
                COALESCE(gelar_depan || ' ', '') ||
                nama_dokter ||
                COALESCE(' ' || gelar_belakang, '')
            )
            FROM dokter_mst
            ORDER BY nama_dokter
        """)
        dokter = [{"id": r[0], "nama": r[1]} for r in cur.fetchall()]

        # Penjamin
        cur.execute("SELECT penjamin_id, penjamin_nama FROM penjamin_mst ORDER BY penjamin_nama")
        penjamin = [{"id": r[0], "nama": r[1]} for r in cur.fetchall()]

        return jsonify({
            "instalasi": instalasi,
            "ruangan": ruangan,
            "dokter": dokter,
            "penjamin": penjamin
        })

    except Exception as e:
        print("🔥 ERROR LOAD FILTER:", e)
        return jsonify({"error": str(e)}), 500


@kunjungan_pasien_api.route("/export_excel", methods=["GET"])
def export_excel():
    import pandas as pd
    from io import BytesIO
    from flask import send_file

    conn = get_db()
    cur = conn.cursor()

    start = request.args.get("start_date")
    end = request.args.get("end_date")
    search = request.args.get("search", "")
    instalasi = request.args.get("instalasi")
    ruangan = request.args.get("ruangan")
    dokter = request.args.get("dokter")
    penjamin = request.args.get("penjamin")

    params = [start, end]
    filters = []

    if search:
        filters.append("(p.no_rm ILIKE %s OR p.nama_lengkap ILIKE %s OR k.nomor_kunjungan ILIKE %s)")
        like = f"%{search}%"
        params.extend([like, like, like])

    if instalasi:
        filters.append("r.instalasi_id = %s")
        params.append(instalasi)

    if ruangan:
        filters.append("r.ruangan_id = %s")
        params.append(ruangan)

    if dokter:
        filters.append("d.dokter_id = %s")
        params.append(dokter)

    if penjamin:
        filters.append("pen.penjamin_id = %s")
        params.append(penjamin)

    filter_sql = " AND ".join(filters)
    if filter_sql:
        filter_sql = " AND " + filter_sql

    query = f"""
        SELECT
            k.nomor_kunjungan,
            p.no_rm,
            p.nama_lengkap,
            r.ruangan_nama,
            TRIM(COALESCE(d.gelar_depan || ' ', '') || d.nama_dokter || COALESCE(' ' || d.gelar_belakang, '')) AS dokter_nama,
            pen.penjamin_nama,
            k.tanggal_kunjungan,
            k.status_pengunjung,
            k.status_antrian
        FROM kunjungan_trx k
        JOIN pasien_mst p ON p.pasien_id = k.pasien_id
        JOIN ruangan_mst r ON r.ruangan_id = k.ruangan_id
        LEFT JOIN dokter_mst d ON d.dokter_id = k.dokter_id
        LEFT JOIN penjamin_mst pen ON pen.penjamin_id = k.penjamin_id
        WHERE k.tanggal_kunjungan::date BETWEEN %s AND %s
        {filter_sql}
        ORDER BY k.kunjungan_id DESC
    """

    df = pd.read_sql(query, conn, params=params)

    output = BytesIO()
    df.to_excel(output, index=False)
    output.seek(0)

    return send_file(
        output,
        mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        as_attachment=True,
        download_name=f"kunjungan_pasien_{start}_to_{end}.xlsx"
    )
