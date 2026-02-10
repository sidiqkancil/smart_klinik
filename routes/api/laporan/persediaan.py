from flask import Blueprint, request, jsonify
from extensions.db import get_db
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from flask import send_file
import io
from openpyxl import Workbook
from reportlab.platypus import Paragraph, Spacer
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.enums import TA_CENTER, TA_RIGHT
from reportlab.lib.pagesizes import A4, landscape
from openpyxl.styles import Font, Alignment, PatternFill, Border, Side


laporan_persediaan_api = Blueprint(
    "laporan_persediaan_api",
    __name__,
    url_prefix="/api/laporan/persediaan"
)
@laporan_persediaan_api.route("", methods=["GET"])
def get_laporan_persediaan():
    search = request.args.get("search")
    start_date = request.args.get("start_date")
    end_date = request.args.get("end_date")
    ruangan_id = request.args.get("ruangan_id")

    if not start_date or not end_date:
        return jsonify({
            "success": False,
            "message": "start_date dan end_date wajib diisi"
        }), 400

    conn = get_db()
    cur = conn.cursor()

    try:
        sql = """
            SELECT *
            FROM laporan_persediaan_periode(%s, %s, %s)
        """
        params = [start_date, end_date, ruangan_id]

        # filter search di LUAR function
        if search:
            sql = """
                SELECT *
                FROM (
                    SELECT *
                    FROM laporan_persediaan_periode(%s, %s, %s)
                ) t
                WHERE
                    t.nama_obat_alkes ILIKE %s
                    OR t.kode_obat_alkes ILIKE %s
            """
            params = [
                start_date,
                end_date,
                ruangan_id,
                f"%{search}%",
                f"%{search}%"
            ]

        cur.execute(sql, params)

        columns = [desc[0] for desc in cur.description]
        rows = cur.fetchall()

        return jsonify([dict(zip(columns, row)) for row in rows])

    except Exception as e:
        print("🔥 ERROR LAPORAN PERSEDIAAN:", e)
        return jsonify({
            "success": False,
            "message": str(e)
        }), 500

    finally:
        cur.close()
        conn.close()


        
def format_idr(value):
    if value is None:
        return "0,00"
    return f"{value:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


# ===== FOOTER PAGE NUMBER (TENGAH BAWAH) =====
def draw_page_number(canvas, doc):
    canvas.setFont("Helvetica", 8)
    text = f"Page {doc.page}"
    canvas.drawCentredString(
        doc.pagesize[0] / 2,  # tengah halaman
        15,                   # bawah
        text
    )

@laporan_persediaan_api.route("/export/pdf")
def export_pdf():

    start_date = request.args.get("start_date")
    end_date = request.args.get("end_date")
    search = request.args.get("search")
    ruangan_id = request.args.get("ruangan_id")

    if not start_date or not end_date:
        return jsonify({
            "success": False,
            "message": "start_date dan end_date wajib diisi"
        }), 400

    if not ruangan_id:
        return jsonify({
            "success": False,
            "message": "ruangan_id wajib diisi"
        }), 400

    conn = get_db()
    cur = conn.cursor()

    try:
        # ================= QUERY =================
        sql = """
            SELECT *
            FROM laporan_persediaan_periode(%s, %s, %s)
        """
        params = [start_date, end_date, ruangan_id]

        if search:
            sql = """
                SELECT * FROM (
                    SELECT *
                    FROM laporan_persediaan_periode(%s, %s, %s)
                ) t
                WHERE t.nama_obat_alkes ILIKE %s
                   OR t.kode_obat_alkes ILIKE %s
            """
            params = [
                start_date, end_date, ruangan_id,
                f"%{search}%", f"%{search}%"
            ]

        cur.execute(sql, params)
        rows = cur.fetchall()
        cols = [d[0] for d in cur.description]
        idx = {name: i for i, name in enumerate(cols)}

        # ================= LEBAR KOLOM =================
        col_widths = [
            35,   # No
            75,   # Kode
            70,   # Jenis
            65,   # Kategori
            230,  # Nama Obat
            55,   # Saldo Awal
            55,   # Stok Masuk
            55,   # Mutasi Masuk
            55,   # Stok Keluar
            55,   # Mutasi Keluar
            55,   # Stok Akhir
            65,   # HPP
            80    # Nilai
        ]

        page_width = sum(col_widths) + 30
        page_height = 595

        buffer = io.BytesIO()
        doc = SimpleDocTemplate(
            buffer,
            pagesize=(page_width, page_height),
            leftMargin=15,
            rightMargin=15,
            topMargin=30,
            bottomMargin=30
        )

        styles = getSampleStyleSheet()
        elements = []

        # ================= JUDUL =================
        elements.append(Paragraph(
            "LAPORAN PERSEDIAAN OBAT",
            ParagraphStyle("title", parent=styles["Title"], alignment=TA_CENTER)
        ))
        elements.append(Spacer(1, 8))

        elements.append(Paragraph(
            f"Periode : {start_date} s/d {end_date}",
            ParagraphStyle("periode", parent=styles["Normal"], alignment=TA_CENTER)
        ))
        elements.append(Spacer(1, 16))

        # ================= HEADER =================
        header = [
            "No", "Kode Obat", "Jenis", "Kategori", "Nama Obat",
            "Saldo Awal", "Stok Masuk", "Mutasi Masuk",
            "Stok Keluar", "Mutasi Keluar",
            "Stok Akhir", "HPP", "Nilai Persediaan"
        ]

        table_data = [header]

        # ================= ISI =================
        for i, r in enumerate(rows, start=1):
            table_data.append([
                i,
                r[idx["kode_obat_alkes"]],
                r[idx["jenis"]],
                r[idx["kategori"]],
                Paragraph(
                    r[idx["nama_obat_alkes"]],
                    ParagraphStyle("wrap", parent=styles["Normal"], fontSize=8)
                ),
                r[idx["saldo_awal"]],
                r[idx["stok_masuk"]],
                r[idx["mutasi_masuk"]],
                r[idx["stok_keluar"]],
                r[idx["mutasi_keluar"]],
                r[idx["stok_akhir"]],
                format_idr(r[idx["hpp_avg"]]),
                format_idr(r[idx["nilai_persediaan"]]),
            ])

        table = Table(
            table_data,
            repeatRows=1,
            colWidths=col_widths
        )

        table.setStyle(TableStyle([
            ("GRID", (0,0), (-1,-1), 0.5, colors.grey),
            ("BACKGROUND", (0,0), (-1,0), colors.lightgrey),
            ("FONTNAME", (0,0), (-1,0), "Helvetica-Bold"),
            ("FONTSIZE", (0,0), (-1,0), 7.5),
            ("FONTSIZE", (0,1), (-1,-1), 8),

            # STOK CENTER
            ("ALIGN", (5,1), (10,-1), "CENTER"),
            ("VALIGN", (0,0), (-1,-1), "MIDDLE"),

            # UANG KANAN
            ("ALIGN", (11,1), (12,-1), "RIGHT"),

            ("TOPPADDING", (0,0), (-1,-1), 6),
            ("BOTTOMPADDING", (0,0), (-1,-1), 6),
        ]))

        elements.append(table)

        doc.build(
            elements,
            onFirstPage=draw_page_number,
            onLaterPages=draw_page_number
        )

        buffer.seek(0)
        return send_file(buffer, mimetype="application/pdf")

    finally:
        cur.close()
        conn.close()

@laporan_persediaan_api.route("/export/excel")
def export_excel():
    start_date = request.args.get("start_date")
    end_date = request.args.get("end_date")
    search = request.args.get("search")
    ruangan_id = request.args.get("ruangan_id")

    if not start_date or not end_date:
        return jsonify({
            "success": False,
            "message": "start_date dan end_date wajib diisi"
        }), 400

    if not ruangan_id:
        return jsonify({
            "success": False,
            "message": "ruangan_id wajib diisi"
        }), 400

    conn = get_db()
    cur = conn.cursor()

    try:
        # ================= QUERY =================
        sql = """
            SELECT *
            FROM laporan_persediaan_periode(%s, %s, %s)
        """
        params = [start_date, end_date, ruangan_id]

        if search:
            sql = """
                SELECT * FROM (
                    SELECT *
                    FROM laporan_persediaan_periode(%s, %s, %s)
                ) t
                WHERE t.nama_obat_alkes ILIKE %s
                   OR t.kode_obat_alkes ILIKE %s
            """
            params = [
                start_date, end_date, ruangan_id,
                f"%{search}%", f"%{search}%"
            ]

        cur.execute(sql, params)
        rows = cur.fetchall()
        cols = [d[0] for d in cur.description]
        idx = {name: i for i, name in enumerate(cols)}

        wb = Workbook()
        ws = wb.active
        ws.title = "Laporan Persediaan"

        # ================= STYLE =================
        header_fill = PatternFill("solid", fgColor="DDDDDD")
        header_font = Font(bold=True)
        center = Alignment(horizontal="center", vertical="center", wrap_text=True)
        left_wrap = Alignment(horizontal="left", vertical="center", wrap_text=True)
        right_wrap = Alignment(horizontal="right", vertical="center", wrap_text=True)

        thin_border = Border(
            left=Side(style="thin"),
            right=Side(style="thin"),
            top=Side(style="thin"),
            bottom=Side(style="thin"),
        )

        # ================= JUDUL =================
        ws.merge_cells("A1:M1")
        ws["A1"] = "LAPORAN PERSEDIAAN OBAT"
        ws["A1"].font = Font(bold=True, size=14)
        ws["A1"].alignment = center

        ws.merge_cells("A2:M2")
        ws["A2"] = f"Periode : {start_date} s/d {end_date}"
        ws["A2"].alignment = center

        header_row = 4

        # ================= HEADER =================
        headers = [
            "No", "Kode Obat", "Jenis", "Kategori", "Nama Obat",
            "Saldo Awal", "Stok Masuk", "Mutasi Masuk",
            "Stok Keluar", "Mutasi Keluar",
            "Stok Akhir", "HPP", "Nilai Persediaan"
        ]

        for col, h in enumerate(headers, start=1):
            cell = ws.cell(row=header_row, column=col, value=h)
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = center
            cell.border = thin_border

        # ================= ISI DATA =================
        start_data_row = header_row + 1

        for i, r in enumerate(rows, start=1):
            row_num = start_data_row + i - 1
            ws.append([
                i,
                r[idx["kode_obat_alkes"]],
                r[idx["jenis"]],
                r[idx["kategori"]],
                r[idx["nama_obat_alkes"]],
                r[idx["saldo_awal"]],
                r[idx["stok_masuk"]],
                r[idx["mutasi_masuk"]],
                r[idx["stok_keluar"]],
                r[idx["mutasi_keluar"]],
                r[idx["stok_akhir"]],
                r[idx["hpp_avg"]],
                r[idx["nilai_persediaan"]],
            ])

            for col in range(1, 14):
                cell = ws.cell(row=row_num, column=col)
                cell.border = thin_border
                cell.alignment = left_wrap

            ws.cell(row_num, 1).alignment = center
            ws.cell(row_num, 2).alignment = center

            # kolom stok center
            for c in range(6, 11):
                ws.cell(row_num, c).alignment = center

            # uang kanan
            for c in (12, 13):
                cell = ws.cell(row_num, c)
                cell.number_format = '#,##0.00'
                cell.alignment = right_wrap

        # ================= LEBAR KOLOM =================
        widths = [6, 14, 14, 12, 45, 12, 12, 12, 12, 12, 12, 14, 18]
        for i, w in enumerate(widths, start=1):
            ws.column_dimensions[chr(64 + i)].width = w

        buffer = io.BytesIO()
        wb.save(buffer)
        buffer.seek(0)

        return send_file(
            buffer,
            as_attachment=True,
            download_name="laporan_persediaan.xlsx",
            mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        )

    finally:
        cur.close()
        conn.close()


@laporan_persediaan_api.route("/kartu-stok", methods=["GET"])
def get_kartu_stok():
    obat_id = request.args.get("obat_id")
    ruangan_id = request.args.get("ruangan_id")
    start_date = request.args.get("start_date")
    end_date = request.args.get("end_date")

    if not obat_id or not ruangan_id:
        return jsonify({
            "success": False,
            "message": "obat_id dan ruangan_id wajib diisi"
        }), 400

    conn = get_db()
    cur = conn.cursor()

    try:
        # ================= SALDO AWAL =================
        saldo_awal = 0
        if start_date:
            sql_saldo_awal = """
                SELECT COALESCE(SUM(qty_masuk - qty_keluar), 0)
                FROM public.kartu_stok_detail
                WHERE obat_id = %s
                  AND ruangan_id = %s
                  AND tanggal::date < %s
            """
            cur.execute(sql_saldo_awal, [obat_id, ruangan_id, start_date])
            saldo_awal = cur.fetchone()[0]

        # ================= DATA DETAIL =================
        sql_data = """
            SELECT
                to_char(tanggal, 'YYYY-MM-DD HH24:MI:SS') AS tanggal,
                ruangan_nama,
                obat_id,
                kode_obat,
                nama_obat,
                nomor_batch,
                to_char(exp_date, 'YYYY-MM-DD HH24:MI:SS') AS exp_date,
                keterangan,
                qty_masuk,
                qty_keluar
            FROM public.kartu_stok_detail
            WHERE obat_id = %s
              AND ruangan_id = %s
        """

        params = [obat_id, ruangan_id]

        if start_date and end_date:
            sql_data += " AND tanggal::date BETWEEN %s AND %s"
            params.extend([start_date, end_date])

        sql_data += " ORDER BY tanggal"

        cur.execute(sql_data, params)
        columns = [d[0] for d in cur.description]
        rows = cur.fetchall()
        data = [dict(zip(columns, r)) for r in rows]

        # ================= TOTAL =================
        sql_total = """
            SELECT
                COALESCE(SUM(qty_masuk), 0),
                COALESCE(SUM(qty_keluar), 0)
            FROM public.kartu_stok_detail
            WHERE obat_id = %s
              AND ruangan_id = %s
        """

        params_total = [obat_id, ruangan_id]

        if start_date and end_date:
            sql_total += " AND tanggal::date BETWEEN %s AND %s"
            params_total.extend([start_date, end_date])

        cur.execute(sql_total, params_total)
        total = cur.fetchone()

        return jsonify({
            "success": True,
            "saldo_awal": saldo_awal,
            "data": data,
            "total": {
                "total_masuk": total[0],
                "total_keluar": total[1]
            }
        })

    except Exception as e:
        print("🔥 ERROR KARTU STOK:", e)
        return jsonify({
            "success": False,
            "message": str(e)
        }), 500

    finally:
        cur.close()
        conn.close()

