from flask import Blueprint, render_template, session, redirect, url_for
from extensions.db import get_db

class Permission:
    def __init__(self, can_add=False, can_edit=False, can_delete=False):
        self.can_add = can_add
        self.can_edit = can_edit
        self.can_delete = can_delete


gudang_farmasi_bp = Blueprint("gudang_farmasi", __name__, url_prefix="/gudang_farmasi")


# ==========================
# PERMISSION HANDLER
# ==========================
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
        return Permission(*row)
    
    return Permission(False, False, False)


# ==========================
# LOAD MENU
# ==========================
def load_menu(role_id, modul_id):
    conn = get_db()
    cur = conn.cursor()
    cur.execute("""
        SELECT m.menu_id, m.menu_nama, m.route, m.icon,
               COALESCE(m.menu_group,'Tanpa Grup'),
               rmm.can_add, rmm.can_edit, rmm.can_delete
        FROM menu_mst m
        JOIN role_menu_map rmm ON rmm.menu_id = m.menu_id
        WHERE m.modul_id = %s AND rmm.role_id = %s AND rmm.can_view = TRUE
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
            "can_delete": r[7]
        }
        for r in rows
    ]


# ==========================
# HALAMAN Gudang Farmasi
# ==========================
@gudang_farmasi_bp.route("/")
def gudang_farmasi():
    if "role_id" not in session:
        return redirect(url_for("auth.login"))

    role_id = session["role_id"]
    modul_id = 8

    menu_modul = load_menu(role_id, modul_id)

    return render_template(
        "gudang_farmasi/gudang_farmasi.html",
        modul_nama="Gudang Farmasi",
        modul_icon="gudang_farmasi.png",
        menu_modul=menu_modul
    )

# ==========================
# HALAMAN Penerimaan Obat
# ==========================
@gudang_farmasi_bp.route("/penerimaan_obat")
def penerimaan_obat():
    if "role_id" not in session:
        return redirect(url_for("auth.login"))

    role_id = session["role_id"]
    modul_id = 8

    permissions = load_permissions(role_id, "gudang_farmasi.penerimaan_obat")
    menu_modul = load_menu(role_id, modul_id)

    return render_template(
        "gudang_farmasi/penerimaan_obat/penerimaan_obat.html",
        modul_nama="Gudang Farmasi",
        modul_icon="gudang_farmasi.png",
        menu_modul=menu_modul,
        permissions=permissions
    )


# ==========================
# HALAMAN Mutasi Obat
# ==========================
@gudang_farmasi_bp.route("/mutasi_obat")
def mutasi_obat():
    if "role_id" not in session:
        return redirect(url_for("auth.login"))

    role_id = session["role_id"]
    modul_id = 8

    permissions = load_permissions(role_id, "gudang_farmasi.mutasi_obat")
    menu_modul = load_menu(role_id, modul_id)

    return render_template(
        "gudang_farmasi/mutasi_obat/mutasi_obat.html",
        modul_nama="Gudang Farmasi",
        modul_icon="gudang_farmasi.png",
        menu_modul=menu_modul,
        permissions=permissions
    )


# ==========================
# HALAMAN Laporan Persediaan
# ==========================
@gudang_farmasi_bp.route("/laporan_persediaan")
def laporan_persediaan():
    if "role_id" not in session:
        return redirect(url_for("auth.login"))

    role_id = session["role_id"]
    modul_id = 8

    # permission bisa disesuaikan (biasanya view-only)
    permissions = load_permissions(
        role_id,
        "gudang_farmasi.laporan_persediaan"
    )

    menu_modul = load_menu(role_id, modul_id)

    return render_template(
        "gudang_farmasi/laporan/laporan_persediaan.html",
        modul_nama="Gudang Farmasi",
        modul_icon="gudang_farmasi.png",
        menu_modul=menu_modul,
        permissions=permissions
    )



# ==========================
# HALAMAN Laporan Persediaan
# ==========================
@gudang_farmasi_bp.route("/laporan_kartu_stok")
def laporan_kartu_stok():
    if "role_id" not in session:
        return redirect(url_for("auth.login"))

    role_id = session["role_id"]
    modul_id = 8

    # permission bisa disesuaikan (biasanya view-only)
    permissions = load_permissions(
        role_id,
        "gudang_farmasi.laporan_kartu_stok"
    )

    menu_modul = load_menu(role_id, modul_id)

    return render_template(
        "gudang_farmasi/laporan/laporan_kartu_stok.html",
        modul_nama="Gudang Farmasi",
        modul_icon="gudang_farmasi.png",
        menu_modul=menu_modul,
        permissions=permissions
    )