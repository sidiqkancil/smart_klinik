from flask import Blueprint, render_template, request, redirect, url_for, session
from extensions.db import get_db

import bcrypt

auth_bp = Blueprint("auth", __name__)

# ===========================
# LOGIN
# ===========================
@auth_bp.route("/login", methods=["GET", "POST"])
def login():
    error = None

    if request.method == "POST":
        username = request.form.get("username")
        password = request.form.get("password")

        conn = get_db()
        cur = conn.cursor()

        # Ambil user berdasarkan username
        cur.execute("""
            SELECT users_id, username, password, role_id, pegawai_id
            FROM users_mst
            WHERE username = %s AND status = TRUE
        """, (username,))

        user = cur.fetchone()
        cur.close()
        conn.close()

        if user:
            user_id = user[0]
            username_db = user[1]
            hash_pwd = user[2]
            role_id = user[3]
            pegawai_id = user[4]

            # cek password hash
            if bcrypt.checkpw(password.encode("utf-8"), hash_pwd.encode("utf-8")):
                session["users_id"] = user_id
                session["username"] = username_db
                session["role_id"] = role_id
                session["pegawai_id"] = pegawai_id

                return redirect(url_for("auth.after_login"))
            else:
                error = "Password salah!"
        else:
            error = "Username tidak ditemukan!"

    return render_template("auth/login.html", error=error)


# ===========================
# AFTER LOGIN → PILIH MODUL
# ===========================
@auth_bp.route("/after_login", methods=["GET", "POST"])
def after_login():
    if "users_id" not in session:
        return redirect(url_for("auth.login"))

    # Jika user memilih modul
    if request.method == "POST":
        selected_modul = request.form.get("modul")

        routes = {
            "admin": "admin.admin_dashboard",
            "pendaftaran": "pendaftaran.pendaftaran",
            "klinik": "klinik.klinik",
            "gudang farmasi": "gudang_farmasi.gudang_farmasi",
            "apotek": "apotek.apotek",
            "kasir": "kasir.kasir",
            "laboratorium": "laboratorium.laboratorium"
        }

        if selected_modul in routes:
            return redirect(url_for(routes[selected_modul]))

        return "Modul belum di-mapping!", 400

    conn = get_db()
    cur = conn.cursor()

    # nama user
    cur.execute("""
        SELECT u.username, p.nama_lengkap
        FROM users_mst u
        LEFT JOIN pegawai_mst p ON u.pegawai_id = p.pegawai_id
        WHERE u.users_id = %s
    """, (session["users_id"],))

    row = cur.fetchone()
    session["display_name"] = row[1] if row[1] else row[0]

    # ambil modul berdasarkan role
    cur.execute("""
        SELECT 
            m.modul_id,
            m.modul_nama,
            COALESCE(mg.modul_group_nama, 'Tanpa Grup') AS grup,
            m.icon,
            mg.modul_group_id
        FROM role_modul_map rm
        JOIN modul_mst m ON rm.modul_id = m.modul_id
        LEFT JOIN modul_group_mst mg ON m.modul_group_id = mg.modul_group_id
        WHERE rm.role_id = %s
        ORDER BY mg.modul_group_id ASC NULLS LAST, m.modul_nama ASC
    """, (session["role_id"],))

    rows = cur.fetchall()
    cur.close()
    conn.close()

    modul_user = [
        {
            "modul_id": r[0],
            "modul_nama": r[1],
            "grup": r[2],
            "icon": r[3],
            "group_id": r[4] if r[4] else 99999
        }
        for r in rows
    ]

    # AUTO LOGIN jika hanya satu modul
    if len(modul_user) == 1:
        only = modul_user[0]["modul_nama"].lower()

        if only == "admin":
            return redirect(url_for("admin.admin_dashboard"))
        elif only == "pendaftaran":
            return redirect(url_for("pendaftaran.pendaftaran"))
        elif only == "klinik":
            return redirect(url_for("klinik.klinik"))
        elif only == "Gudang Farmasi":
            return redirect(url_for("gudang_farmasi.gudang_farmasi"))
        elif only == "apotek":
            return redirect(url_for("apotek.apotek"))
        elif only == "kasir":
            return redirect(url_for("kasir.kasir"))
        elif only == "laboratorium":
            return redirect(url_for("laboratorium.laboratorium"))

    # kelompokkan modul
    modul_grup = []
    seen = set()
    for item in sorted(modul_user, key=lambda x: x["group_id"]):
        if item["grup"] not in seen:
            modul_grup.append(item["grup"])
            seen.add(item["grup"])

    return render_template(
        "auth/pilih_modul.html",
        modul_user=modul_user,
        modul_grup=modul_grup,
        display_name=session["display_name"]
    )

# ===========================
# LOGOUT
# ===========================    
@auth_bp.route("/logout")
def logout():
    session.clear()
    return redirect(url_for("auth.login"))
