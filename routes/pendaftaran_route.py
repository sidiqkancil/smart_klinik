from flask import Blueprint, render_template, session, redirect, url_for, request, jsonify
from extensions.db import get_db

# ====================================
# CLASS PERMISSION (sama dengan admin)
# ====================================
class Permission:
    def __init__(self, can_add=False, can_edit=False, can_delete=False):
        self.can_add = can_add
        self.can_edit = can_edit
        self.can_delete = can_delete

# ====================================
# BLUEPRINT
# ====================================
pendaftaran_bp = Blueprint(
    "pendaftaran",
    __name__,
    url_prefix="/pendaftaran"
)

# ====================================
# AMBIL MENU UNTUK SIDEBAR
# ====================================
def load_menu(role_id, modul_id):
    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT 
            m.menu_id,
            m.menu_nama,
            m.route,
            m.icon,
            COALESCE(m.menu_group, 'Tanpa Grup'),
            rmm.can_add,
            rmm.can_edit,
            rmm.can_delete
        FROM menu_mst m
        JOIN role_menu_map rmm ON rmm.menu_id = m.menu_id
        WHERE m.modul_id = %s 
          AND rmm.role_id = %s 
          AND rmm.can_view = TRUE
        ORDER BY m.urut
    """, (modul_id, role_id))

    rows = cur.fetchall()
    cur.close()
    conn.close()

    return [
        {
            "menu_id": r[0],
            "menu_nama": r[1],
            "route": r[2],
            "icon": r[3],
            "menu_group": r[4],
            "can_add": r[5],
            "can_edit": r[6],
            "can_delete": r[7],
        }
        for r in rows
    ]

# ====================================
# AMBIL PERMISSION
# ====================================
def load_permissions(role_id, menu_route):
    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT rmm.can_add, rmm.can_edit, rmm.can_delete
        FROM role_menu_map rmm
        JOIN menu_mst m ON m.menu_id = rmm.menu_id
        WHERE rmm.role_id = %s AND m.route = %s
    """, (role_id, menu_route))

    row = cur.fetchone()

    cur.close()
    conn.close()

    if row:
        return Permission(can_add=row[0], can_edit=row[1], can_delete=row[2])

    return Permission()


# ====================================
# HALAMAN UTAMA MODUL PENDAFTARAN
# ====================================
@pendaftaran_bp.route("/")
def pendaftaran():
    if "role_id" not in session:
        return redirect(url_for("auth.login"))

    role_id = session["role_id"]
    modul_id = 2  # pastikan modul_pendaftaran = 2 di DB

    menu_modul = load_menu(role_id, modul_id)

    return render_template(
        "pendaftaran/pendaftaran.html",
        modul_nama="Pendaftaran",
        modul_icon="pendaftaran.png",
        menu_modul=menu_modul
    )


# ====================================
# FORM PENDAFTARAN PASIEN
# ====================================
@pendaftaran_bp.route("/pasien")
def pendaftaran_pasien():
    if "role_id" not in session:
        return redirect(url_for("auth.login"))

    role_id = session["role_id"]
    modul_id = 2

    # permission sesuai menu route
    permissions = load_permissions(role_id, "pendaftaran_pasien.pendaftaran_pasien")
    menu_modul = load_menu(role_id, modul_id)

    return render_template(
        "pendaftaran/pendaftaran_pasien/pendaftaran_pasien.html",
        modul_nama="Pendaftaran",
        modul_icon="pendaftaran.png",
        menu_modul=menu_modul,
        permissions=permissions
    )

# ====================================
# DAFTAR KUNJUNGAN PASIEN
# ====================================
@pendaftaran_bp.route("/kunjungan")
def kunjungan_pasien():
    if "role_id" not in session:
        return redirect(url_for("auth.login"))

    role_id = session["role_id"]
    modul_id = 2  # Modul Pendaftaran tetap ID 2

    # Load permission berdasarkan route menu
    permissions = load_permissions(role_id, "pendaftaran.kunjungan_pasien")

    menu_modul = load_menu(role_id, modul_id)

    return render_template(
        "pendaftaran/kunjungan_pasien/kunjungan_pasien.html",
        modul_nama="Pendaftaran",
        modul_icon="pendaftaran.png",
        menu_modul=menu_modul,
        permissions=permissions
    )

# ====================================
# SIMPAN PENDAFTARAN PASIEN (POST)
# ====================================
@pendaftaran_bp.route("/pasien/save", methods=["POST"])
def simpan_pendaftaran_pasien():
    if "role_id" not in session:
        return redirect(url_for("auth.login"))

    permissions = load_permissions(session["role_id"], "pendaftaran_pasien.pendaftaran_pasien")
    if not permissions.can_add:
        return jsonify({"status": "forbidden"}), 403

    nama_pasien = request.form.get("nama_pasien")
    nik = request.form.get("nik")
    no_bpjs = request.form.get("no_bpjs")
    tgl_lahir = request.form.get("tgl_lahir")
    alamat = request.form.get("alamat")

    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        INSERT INTO pasien_mst (nama_pasien, nik, no_bpjs, tgl_lahir, alamat)
        VALUES (%s, %s, %s, %s, %s)
        RETURNING pasien_id
    """, (nama_pasien, nik, no_bpjs, tgl_lahir, alamat))

    pasien_id = cur.fetchone()[0]
    conn.commit()
    cur.close()
    conn.close()

    return jsonify({
        "status": "success",
        "message": "Pendaftaran pasien berhasil!",
        "pasien_id": pasien_id
    })
