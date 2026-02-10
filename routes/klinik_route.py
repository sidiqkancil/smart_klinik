from flask import Blueprint, render_template, session, redirect, url_for
from extensions.db import get_db

class Permission:
    def __init__(self, can_add=False, can_edit=False, can_delete=False):
        self.can_add = can_add
        self.can_edit = can_edit
        self.can_delete = can_delete


klinik_bp = Blueprint("klinik", __name__, url_prefix="/klinik")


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
# HALAMAN UTAMA KLINIK
# ==========================
@klinik_bp.route("/")
def klinik():
    if "role_id" not in session:
        return redirect(url_for("auth.login"))

    role_id = session["role_id"]
    modul_id = 4

    menu_modul = load_menu(role_id, modul_id)

    return render_template(
        "klinik/klinik.html",
        modul_nama="Klinik",
        modul_icon="klinik.png",
        menu_modul=menu_modul
    )


# ==========================
# HALAMAN DAFTAR PASIEN
# ==========================
@klinik_bp.route("/daftar_pasien")
def daftar_pasien():
    if "role_id" not in session:
        return redirect(url_for("auth.login"))

    role_id = session["role_id"]
    modul_id = 4

    permissions = load_permissions(role_id, "klinik.daftar_pasien") or Permission(False, False, False)
    menu_modul = load_menu(role_id, modul_id)

    return render_template(
        "klinik/daftar_pasien/daftar_pasien.html",
        modul_nama="Klinik",
        modul_icon="klinik.png",
        menu_modul=menu_modul,
        permissions=permissions
    )


# ==========================
# HALAMAN DISPLAY ANTRIAN
# ==========================
@klinik_bp.route("/display_antrian")
def display_antrian():
    if "role_id" not in session:
        return redirect(url_for("auth.login"))

    role_id = session["role_id"]
    modul_id = 4

    menu_modul = load_menu(role_id, modul_id)

    return render_template(
        "klinik/display_antrian/display_antrian.html",
        modul_nama="Display Antrian",
        modul_icon="klinik.png",
        menu_modul=menu_modul
    )
