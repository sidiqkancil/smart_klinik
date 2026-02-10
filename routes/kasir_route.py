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
kasir_bp = Blueprint(
    "kasir",
    __name__,
    url_prefix="/kasir"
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
# HALAMAN UTAMA MODUL KASIR
# ====================================
@kasir_bp.route("/")
def kasir():
    if "role_id" not in session:
        return redirect(url_for("auth.login"))

    role_id = session["role_id"]
    modul_id = 6  

    menu_modul = load_menu(role_id, modul_id)

    return render_template(
        "kasir/kasir.html",
        modul_nama="Kasir",
        modul_icon="Kasir.png",
        menu_modul=menu_modul
    )


@kasir_bp.route("/pembayaran_tagihan_pasien")
def pembayaran_tagihan_pasien():
    if "role_id" not in session:
        return redirect(url_for("auth.login"))

    role_id = session["role_id"]
    modul_id = 6  # modul kasir

    permissions = load_permissions(
        role_id,
        "kasir.pembayaran_tagihan_pasien"  # HARUS sama dengan menu.route
    )

    menu_modul = load_menu(role_id, modul_id)

    return render_template(
        "kasir/pembayaran_tagihan_pasien/pembayaran_tagihan_pasien.html",
        modul_nama="Kasir",
        modul_icon="kasir.png",
        menu_modul=menu_modul,
        permissions=permissions
    )
