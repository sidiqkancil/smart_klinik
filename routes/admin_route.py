from flask import Blueprint, render_template, session, redirect, url_for, request, jsonify
from extensions.db import get_db


import bcrypt
# ================================
# CLASS PERMISSION
# ================================
class Permission:
    def __init__(self, can_add=False, can_edit=False, can_delete=False):
        self.can_add = can_add
        self.can_edit = can_edit
        self.can_delete = can_delete

admin_bp = Blueprint("admin", __name__, url_prefix="/admin")

# ============================================================
# FUNGSI: AMBIL PERMISSION (add, edit, delete)
# ============================================================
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
        return Permission(
            can_add=row[0],
            can_edit=row[1],
            can_delete=row[2]
        )

    return Permission(False, False, False)


# ============================================================
# FUNGSI: MENU SIDEBAR
# ============================================================
def load_menu(user_role, modul_id):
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
    """, (modul_id, user_role))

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


# ============================================================
# DASHBOARD
# ============================================================
@admin_bp.route("/")
def admin_dashboard():
    if "role_id" not in session:
        return redirect(url_for("auth.login"))

    menu_modul = load_menu(session["role_id"], 1)

    return render_template(
        "admin/dashboard.html",
        modul_nama="Admin",
        modul_icon="admin.png",
        menu_modul=menu_modul
    )


# ============================================================
# USERS LIST
# ============================================================
@admin_bp.route("/users")
def users_list():
    if "role_id" not in session:
        return redirect(url_for("auth.login"))

    role_id = session["role_id"]
    modul_id = 1

    menu_modul = load_menu(role_id, modul_id)

    # ROUTE SESUAI DATABASE: admin.users_list
    permissions = load_permissions(role_id, "admin.users_list")

    conn = get_db()
    cur = conn.cursor()

    # Ambil users
    cur.execute("""
        SELECT 
            u.users_id,
            u.username,
            u.pegawai_id,
            u.status,
            u.role_id,
            COALESCE(p.nama_lengkap, '-') AS pegawai_nama,
            COALESCE(r.role_nama, '-') AS role_nama
        FROM users_mst u
        LEFT JOIN pegawai_mst p ON p.pegawai_id = u.pegawai_id
        LEFT JOIN role_mst r ON r.role_id = u.role_id
        ORDER BY u.users_id DESC
    """)
    users = cur.fetchall()

    # roles
    cur.execute("SELECT role_id, role_nama FROM role_mst WHERE status = TRUE")
    roles = cur.fetchall()

    # pegawai
    cur.execute("SELECT pegawai_id, nama_lengkap FROM pegawai_mst ORDER BY nama_lengkap ASC")
    pegawai = cur.fetchall()

    cur.close()
    conn.close()

    return render_template(
        "admin/users/users.html",
        modul_nama="Admin",
        modul_icon="admin.png",
        menu_modul=menu_modul,
        users=users,
        roles=roles,
        pegawai=pegawai,
        permissions=permissions
    )


# ============================================================
# ADD USER
# ============================================================
@admin_bp.route("/users/add", methods=["POST"])
def users_add():

    permissions = load_permissions(session["role_id"], "admin.users_list")
    if not permissions.can_add:
        return jsonify({"status": "forbidden"}), 403

    data = request.form

    hashed = bcrypt.hashpw(
        data["password"].encode("utf-8"),
        bcrypt.gensalt()
    ).decode("utf-8")

    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        INSERT INTO users_mst (username, password, pegawai_id, role_id, status)
        VALUES (%s, %s, %s, %s, TRUE)
    """, (data["username"], hashed, data["pegawai_id"], data["role_id"]))

    conn.commit()
    cur.close()
    conn.close()

    return jsonify({"status": "success"})


# ============================================================
# GET USER DETAIL
# ============================================================
@admin_bp.route("/users/get/<id>")
def users_get(id):

    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT users_id, username, password, pegawai_id, status, role_id
        FROM users_mst
        WHERE users_id = %s
    """, (id,))

    row = cur.fetchone()

    cur.close()
    conn.close()

    return jsonify({
        "users_id": row[0],
        "username": row[1],
        "password": row[2],
        "pegawai_id": row[3],
        "status": row[4],
        "role_id": row[5]
    })


# ============================================================
# EDIT USER
# ============================================================
@admin_bp.route("/users/edit", methods=["POST"])
def users_edit():

    permissions = load_permissions(session["role_id"], "admin.users_list")
    if not permissions.can_edit:
        return jsonify({"status": "forbidden"}), 403

    data = request.form

    conn = get_db()
    cur = conn.cursor()

    if data["password"].strip() == "":
        cur.execute("""
            UPDATE users_mst
            SET username=%s, pegawai_id=%s, role_id=%s, status=%s
            WHERE users_id=%s
        """, (
            data["username"],
            data["pegawai_id"],
            data["role_id"],
            data["status"],
            data["id"]
        ))
    else:
        hashed = bcrypt.hashpw(
            data["password"].encode("utf-8"),
            bcrypt.gensalt()
        ).decode("utf-8")

        cur.execute("""
            UPDATE users_mst
            SET username=%s, password=%s, pegawai_id=%s, role_id=%s, status=%s
            WHERE users_id=%s
        """, (
            data["username"],
            hashed,
            data["pegawai_id"],
            data["role_id"],
            data["status"],
            data["id"]
        ))

    conn.commit()
    cur.close()
    conn.close()

    return jsonify({"status": "success"})


# ============================================================
# DELETE USER
# ============================================================
@admin_bp.route("/users/delete/<id>", methods=["POST"])
def users_delete(id):

    permissions = load_permissions(session["role_id"], "admin.users/list")
    if not permissions.can_delete:
        return jsonify({"status": "forbidden"}), 403

    conn = get_db()
    cur = conn.cursor()

    cur.execute("DELETE FROM users_mst WHERE users_id=%s", (id,))
    conn.commit()

    cur.close()
    conn.close()

    return jsonify({"status": "success"})