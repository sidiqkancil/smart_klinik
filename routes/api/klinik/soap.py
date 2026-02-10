from flask import Blueprint, request, jsonify, session
from extensions.db import get_db
from datetime import datetime

from routes.api.satu_sehat.condition_keluhan_utama_satusehat import (
    send_condition_keluhan_utama_from_db
)
from routes.api.satu_sehat.pemeriksaan_fisik_satusehat import (
    send_pemeriksaan_fisik_from_db
)

from routes.api.satu_sehat.diagnosis_satusehat import (
    send_diagnosis_icd10_from_db,
    send_procedure_icd9_from_db
)

from routes.api.satu_sehat.eresep_satusehat import (
    send_eresep_from_db
)



soap_api = Blueprint("soap_api", __name__)

def to_int(val):
    if val in ("", None):
        return None
    try:
        return int(val)
    except:
        return None

def to_float(val):
    if val in ("", None):
        return None
    try:
        return float(val)
    except:
        return None


# ==============================
# SIMPAN SOAP KUNJUNGAN
# ==============================
@soap_api.route("/api/klinik/soap/save", methods=["POST"])
def save_soap():
    data = request.json
    user_id = session.get("users_id")

    tanggal_soap = data.get("tanggal_soap")
    if not user_id:
        return jsonify({"success": False, "msg": "Sesi habis / tidak ada users_id"}), 401

    kunjungan_id = data.get("kunjungan_id")
    if not kunjungan_id:
        return jsonify({"success": False, "msg": "Kunjungan tidak valid"}), 400

    conn = get_db()
    cur = conn.cursor()

    try:
        # 1️⃣ Ambil info kunjungan (untuk resep kalau ada)
        cur.execute("""
            SELECT dokter_id, ruangan_id, pasien_id
            FROM kunjungan_trx
            WHERE kunjungan_id = %s
        """, (kunjungan_id,))
        row = cur.fetchone()

        if not row:
            return jsonify({"success": False, "msg": "Kunjungan tidak ditemukan"}), 404

        dokter_id, ruangan_asal_id, pasien_id = row
        tanggal_soap_str = data.get("tanggal_soap")

        # 🔥 Parsing tanggal dari frontend
        if tanggal_soap_str:
            try:
                tanggal = datetime.strptime(tanggal_soap_str, "%Y-%m-%dT%H:%M")
            except:
                tanggal = datetime.now()  # fallback jika salah format
        else:
            tanggal = datetime.now()  # fallback jika tidak diisi


        # 2️⃣ Insert ke soap_trx
        cur.execute("""
            INSERT INTO soap_trx (kunjungan_id, dokter_id, users_id, tanggal_soap, ruangan_id)
            VALUES (%s,%s,%s,%s,%s)
            RETURNING soap_id
        """, (kunjungan_id, dokter_id, user_id, tanggal,ruangan_asal_id))
        soap_id = cur.fetchone()[0]

        # 3️⃣ Anamnesa
        cur.execute("""
            INSERT INTO soap_anamnesa_trx (soap_id, anamnesa, alergi_obat, alergi_makanan)
            VALUES (%s,%s,%s,%s)
        """, (
            soap_id,
            data.get("anamnesa", ""),
            data.get("alergi_obat", ""),
            data.get("alergi_makanan", "")
        ))

        # 4️⃣ Pemeriksaan Fisik
        fisik = data.get("fisik") or {}
        cur.execute("""
        INSERT INTO soap_fisik_trx
        (soap_id, td_sistolik, td_diastolik, nadi, rr, suhu, bb, tb, catatan_fisik)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)
        """, (
            soap_id,
            to_int(fisik.get("td_sistolik") or data.get("td_sistolik")),
            to_int(fisik.get("td_diastolik") or data.get("td_diastolik")),
            to_int(fisik.get("nadi") or data.get("nadi")),
            to_int(fisik.get("rr") or data.get("rr")),
            to_float(fisik.get("suhu") or data.get("suhu")),
            to_float(fisik.get("bb") or data.get("bb")),
            to_float(fisik.get("tb") or data.get("tb")),
            fisik.get("catatan_fisik") or data.get("catatan_fisik")
            ))



        # 5️⃣ Diagnosa ICD-10 (Penyakit)
        for d in data.get("diagnosa10", []):
            cur.execute("""
                INSERT INTO soap_diagnosa_icd10_trx
                    (soap_id, diagnosa_x_id, diagnosa_utama, kelompok)
                VALUES (%s,%s,%s,%s)
            """, (
                soap_id, d["id"], d["kelompok"] == "utama", d["kelompok"]
            ))

        # 6️⃣ Diagnosa ICD-9 (Tindakan)
        for d in data.get("diagnosa9", []):
            cur.execute("""
                INSERT INTO soap_diagnosa_icd9_trx
                    (soap_id, diagnosa_ix_id, diagnosa_utama, kelompok)
                VALUES (%s,%s,%s,%s)
            """, (
                soap_id, d["id"], d["kelompok"] == "utama", d["kelompok"]
            ))
        # ==============================
        # 7️⃣ E-RESEP (OPSIONAL)
        # ==============================
        resep = data.get("resep", [])   
        if resep:
            today = datetime.now().date()

            ruangan_tujuan_id = 4  # 🔥 FARMASI (bisa diganti dinamis nanti)

            # =====================================================
            # STEP 1: Ambil / increment COUNTER (atomic, per ruangan)
            # =====================================================
            cur.execute("""
                INSERT INTO eresep_counter
                    (tanggal, ruangan_tujuan_id, last_no_antrian, last_no_eresep)
                VALUES (%s, %s, 1, 1)
                ON CONFLICT (tanggal, ruangan_tujuan_id)
                DO UPDATE
                SET last_no_antrian = eresep_counter.last_no_antrian + 1
                RETURNING last_no_antrian, last_no_eresep;
            """, (today, ruangan_tujuan_id))

            row = cur.fetchone()
            no_antrian = row[0]       # ✅ antrian per RUANGAN
            last_seq = row[1]         # nomor eresep terakhir

            # =====================================================
            # STEP 2: Generate nomor e-resep
            # =====================================================
            nomor_eresep = f"ER-{today.strftime('%Y%m%d')}-{last_seq:04d}"

            # =====================================================
            # STEP 3: Increment nomor e-resep
            # =====================================================
            cur.execute("""
                UPDATE eresep_counter
                SET last_no_eresep = last_no_eresep + 1
                WHERE tanggal = %s
                  AND ruangan_tujuan_id = %s
            """, (today, ruangan_tujuan_id))

            # =====================================================
            # STEP 4: Insert ke eresep_trx
            # =====================================================
            cur.execute("""
                INSERT INTO eresep_trx
                    (kunjungan_id, dokter_id, pasien_id, users_id,
                     status_antrian,
                     ruangan_asal_id, ruangan_tujuan_id,
                     soap_id, no_antrian, nomor_eresep, tanggal_eresep)
                VALUES (%s,%s,%s,%s,
                        'ANTRIAN',
                        %s,%s,
                        %s,%s,%s,%s)
                RETURNING eresep_id
            """, (
                kunjungan_id,
                dokter_id,
                pasien_id,
                user_id,
                ruangan_asal_id,
                ruangan_tujuan_id,
                soap_id,
                no_antrian,
                nomor_eresep,
                tanggal_soap
            ))

            eresep_id = cur.fetchone()[0]

            # =====================================================
            # STEP 5: Insert detail resep
            # =====================================================
            for r in resep:
                qty_racikan = None
                if r.get("is_racikan") and r.get("qty_racikan") is not None:
                    qty_racikan = float(r["qty_racikan"])
                cur.execute("""
                    INSERT INTO eresep_detail
                        (
                            eresep_id,
                            obat_id,
                            qty_diminta,
                            qty_diminta_racikan,
                            signa,
                            is_racikan,
                            racikan_group_id,
                            nama_racikan,
                            kekuatan_total,
                            satuan_kekuatan
                        )
                    VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
                """, (
                    eresep_id,
                    r["id"],
                    float(r["qty"]),
                    float(r["qty_racikan"]) if r.get("is_racikan") and r.get("qty_racikan") is not None else None,
                    r["signa"],
                    r.get("is_racikan", False),
                    r.get("racikan_group_id"),
                    r.get("nama_racikan"),
                    r.get("kekuatan_total"),
                    r.get("satuan_kekuatan")
                ))
        # ==============================
        # 8️⃣ LAB ORDER (OPSIONAL)
        # ==============================
        lab_list = data.get("orderLabList", [])
        has_lab = data.get("has_lab", False)

        # ❌ USER NGAKU ISI LAB TAPI DATA KOSONG → GAGAL TOTAL
        if has_lab and not lab_list:
            raise Exception("LAB dipilih tapi data LAB kosong / tidak valid")

        # ❌ VALIDASI STRUKTUR DATA LAB
        for i, lab in enumerate(lab_list):
            if not lab.get("pemeriksaan_lab_id"):
                raise Exception(f"LAB index {i} tidak punya pemeriksaan_lab_id")
            if lab.get("tarif") is None:
                raise Exception(f"LAB index {i} tidak punya tarif")

        # ✅ HANYA MASUK SINI JIKA DATA LAB VALID
        if lab_list:
            today = datetime.now().date()
            ruangan_tujuan_id = 6  # LABORATORIUM

            # =====================================================
            # STEP 1: COUNTER LAB (ATOMIC)
            # =====================================================
            cur.execute("""
                INSERT INTO lab_order_counter (tanggal, ruangan_tujuan_id, last_no)
                VALUES (%s, %s, 1)
                ON CONFLICT (tanggal, ruangan_tujuan_id)
                DO UPDATE
                SET last_no = lab_order_counter.last_no + 1
                RETURNING last_no;
            """, (today, ruangan_tujuan_id))

            last_no = cur.fetchone()[0]

            # =====================================================
            # STEP 2: NOMOR ORDER LAB
            # =====================================================
            nomor_order_lab = f"LB-{today.strftime('%Y%m%d')}-{last_no:04d}"

            # =====================================================
            # STEP 3: INSERT HEADER
            # =====================================================
            cur.execute("""
                INSERT INTO lab_order_trx (
                    soap_id,
                    kunjungan_id,
                    pasien_id,
                    dokter_id,
                    users_id,
                    ruangan_asal_id,
                    ruangan_tujuan_id,
                    status_antrian,
                    nomor_order_lab,
                    tanggal_order,
                    created_at
                )
                VALUES (
                    %s,%s,%s,%s,%s,
                    %s,%s,
                    'ANTRIAN',
                    %s,
                    NOW(),
                    NOW()
                )
                RETURNING lab_order_id
            """, (
                soap_id,
                kunjungan_id,
                pasien_id,
                dokter_id,
                user_id,
                ruangan_asal_id,
                ruangan_tujuan_id,
                nomor_order_lab
            ))

            lab_order_id = cur.fetchone()[0]

            # =====================================================
            # STEP 4: INSERT DETAIL (WAJIB MASUK)
            # =====================================================
            for lab in lab_list:
                cur.execute("""
                    INSERT INTO lab_order_detail
                        (
                            lab_order_id,
                            pemeriksaan_lab_id,
                            qty,
                            harga,
                            catatan
                        )
                    VALUES (%s,%s,%s,%s,%s)
                """, (
                    lab_order_id,
                    int(lab["pemeriksaan_lab_id"]),
                    int(lab.get("qty", 1)),
                    float(lab["tarif"]),
                    lab.get("catatan", "")
                ))





    # 🔥 UPDATE STATUS ANTRIAN → SEDANG DIPERIKSA
        cur.execute("""
        UPDATE kunjungan_trx
        SET status_antrian = 'SUDAH DIPERIKSA',
        updated_at = NOW()
        WHERE kunjungan_id = %s
        """, (kunjungan_id,))

        conn.commit()
        send_condition_keluhan_utama_from_db(soap_id)
        send_pemeriksaan_fisik_from_db(soap_id)
        send_diagnosis_icd10_from_db(soap_id)
        send_procedure_icd9_from_db(soap_id)
        send_eresep_from_db(soap_id)
        cur.close()
        conn.close()
        return jsonify({"success": True, "soap_id": soap_id})

    except Exception as e:
        conn.rollback()
        cur.close()
        conn.close()
        print("[ERROR SAVE SOAP]:", e)
        return jsonify({"success": False, "msg": "Gagal simpan SOAP"}), 500

# ==============================
# GET LIST SOAP by kunjungan_id
# ==============================
@soap_api.route("/api/klinik/soap/list/<int:kunjungan_id>", methods=["GET"])
def list_soap(kunjungan_id):

    if "users_id" not in session:
        return jsonify({"success": False, "msg": "Unauthorized"}), 401

    conn = get_db()
    cur = conn.cursor()

    try:
        # 1️⃣ Ambil SEMUA SOAP + anamnesa + fisik (SATU QUERY)
        cur.execute("""
            SELECT
                s.soap_id,
                s.tanggal_soap,
                r.ruangan_nama,

                a.anamnesa,
                a.alergi_obat,
                a.alergi_makanan,

                f.td_sistolik,
                f.td_diastolik,
                f.nadi,
                f.rr,
                f.suhu,
                f.bb,
                f.tb,
                f.catatan_fisik

            FROM soap_trx s
            LEFT JOIN soap_anamnesa_trx a ON a.soap_id = s.soap_id
            LEFT JOIN soap_fisik_trx f ON f.soap_id = s.soap_id
            LEFT JOIN ruangan_mst r ON r.ruangan_id = s.ruangan_id
            WHERE s.kunjungan_id = %s
            ORDER BY s.tanggal_soap DESC
        """, (kunjungan_id,))

        soap_rows = cur.fetchall()
        if not soap_rows:
            return jsonify([])

        soap_ids = [r[0] for r in soap_rows]

        # 2️⃣ ICD-10 (SATU QUERY)
        cur.execute("""
            SELECT d.soap_id, dx.diagnosa_x_kode, dx.diagnosa_x_nama, d.kelompok
            FROM soap_diagnosa_icd10_trx d
            JOIN diagnosa_x_mst dx ON dx.diagnosa_x_id = d.diagnosa_x_id
            WHERE d.soap_id = ANY(%s)
        """, (soap_ids,))

        icd10_map = {}
        for r in cur.fetchall():
            icd10_map.setdefault(r[0], []).append({
                "kode": r[1],
                "nama": r[2],
                "kelompok": r[3]
            })

        # 3️⃣ ICD-9 (SATU QUERY)
        cur.execute("""
            SELECT d.soap_id, ix.diagnosa_ix_kode, ix.diagnosa_ix_nama
            FROM soap_diagnosa_icd9_trx d
            JOIN diagnosa_ix_mst ix ON ix.diagnosa_ix_id = d.diagnosa_ix_id
            WHERE d.soap_id = ANY(%s)
        """, (soap_ids,))

        icd9_map = {}
        for r in cur.fetchall():
            icd9_map.setdefault(r[0], []).append({
                "kode": r[1],
                "nama": r[2]
            })

        # 4️⃣ Resep (SATU QUERY)
        cur.execute("""
            SELECT e.soap_id, o.nama_obat, d.qty_diminta, d.signa
            FROM eresep_trx e
            JOIN eresep_detail d ON d.eresep_id = e.eresep_id
            JOIN obat_mst o ON o.obat_id = d.obat_id
            WHERE e.soap_id = ANY(%s)
        """, (soap_ids,))

        resep_map = {}
        for r in cur.fetchall():
            resep_map.setdefault(r[0], []).append({
                "nama": r[1],
                "qty": r[2],
                "signa": r[3]
            })

        # 5️⃣ Final JSON (STRUKTUR TETAP)
        result = []
        for r in soap_rows:
            soap_id = r[0]
            result.append({
                "soap_id": soap_id,
                "tanggal": r[1].strftime("%Y-%m-%d %H:%M:%S") if r[1] else None,
                "ruangan": r[2],
                "anamnesa": r[3] or "",
                "alergi_obat": r[4] or "",
                "alergi_makanan": r[5] or "",
                "fisik": {
                    "td_sistolik": r[6],
                    "td_diastolik": r[7],
                    "nadi": r[8],
                    "rr": r[9],
                    "suhu": r[10],
                    "bb": r[11],
                    "tb": r[12],
                    "catatan_fisik": r[13] or ""
                },
                "diagnosa10": icd10_map.get(soap_id, []),
                "diagnosa9": icd9_map.get(soap_id, []),
                "resep": resep_map.get(soap_id, [])
            })

        return jsonify(result)

    except Exception as e:
        print("[ERROR SOAP LIST]:", e)
        return jsonify({"success": False, "msg": "Gagal ambil SOAP"}), 500
    finally:
        cur.close()
        conn.close()


#Delete Soap#

@soap_api.route("/soap/delete/<int:id>", methods=["DELETE"])
def delete_soap(id):
    conn = get_db()
    cur = conn.cursor()

    try:
        # 1️⃣ Cek apakah SOAP punya resep yg sudah diverifikasi farmasi
        cur.execute("""
            SELECT obat_penjualan_id
            FROM eresep_trx
            WHERE soap_id = %s
            LIMIT 1
        """, (id,))
        trx = cur.fetchone()

        if trx and trx[0] is not None:
            return jsonify({
                "success": False,
                "blocked": True,
                "msg": "SOAP tidak dapat dihapus karena resep telah diverifikasi farmasi."
            }), 200

        # 2️⃣ Hapus semua detail SOAP (karena ada banyak tabel child)
        cur.execute("DELETE FROM soap_anamnesa_trx WHERE soap_id = %s", (id,))
        cur.execute("DELETE FROM soap_fisik_trx WHERE soap_id = %s", (id,))
        cur.execute("DELETE FROM soap_diagnosa_icd10_trx WHERE soap_id = %s", (id,))
        cur.execute("DELETE FROM soap_diagnosa_icd9_trx WHERE soap_id = %s", (id,))
        cur.execute("DELETE FROM eresep_trx WHERE soap_id = %s", (id,))  # optional

        # 3️⃣ Hapus SOAP utama
        cur.execute("DELETE FROM soap_trx WHERE soap_id = %s", (id,))

        conn.commit()
        cur.close()
        conn.close()

        return jsonify({
            "success": True,
            "msg": "SOAP berhasil dihapus"
        })

    except Exception as e:
        conn.rollback()
        cur.close()
        conn.close()
        print("[ERR DELETE SOAP]", e)
        return jsonify({"success": False, "msg": "Gagal menghapus SOAP"}), 500

@soap_api.route("/api/klinik/soap/detail/<int:soap_id>", methods=["GET"])
def soap_detail(soap_id):
    conn = get_db()
    cur = conn.cursor()

    try:
        # 1️⃣ Ambil header SOAP
        cur.execute("""
            SELECT s.soap_id, s.kunjungan_id, s.tanggal_soap,
                   a.anamnesa, a.alergi_obat, a.alergi_makanan,
                   f.td_sistolik, f.td_diastolik, f.nadi, f.rr, f.suhu, f.bb, f.tb, f.catatan_fisik
            FROM soap_trx s
            LEFT JOIN soap_anamnesa_trx a ON s.soap_id = a.soap_id
            LEFT JOIN soap_fisik_trx f ON s.soap_id = f.soap_id
            WHERE s.soap_id = %s
        """, (soap_id,))
        
        row = cur.fetchone()
        if not row:
            return jsonify({"success": False, "msg": "SOAP tidak ditemukan"}), 404

        # 2️⃣ Diagnosa ICD-10
        cur.execute("""
            SELECT d.diagnosa_x_id, dx.diagnosa_x_kode, dx.diagnosa_x_nama, d.kelompok
            FROM soap_diagnosa_icd10_trx d
            JOIN diagnosa_x_mst dx ON dx.diagnosa_x_id = d.diagnosa_x_id
            WHERE d.soap_id = %s
        """, (soap_id,))
        diagnosa10 = [
            {"id": r[0], "kode": r[1], "nama": r[2], "kelompok": r[3]} for r in cur.fetchall()
        ]

        # 3️⃣ Diagnosa ICD-9
        cur.execute("""
            SELECT d.diagnosa_ix_id, ix.diagnosa_ix_kode, ix.diagnosa_ix_nama, d.kelompok
            FROM soap_diagnosa_icd9_trx d
            JOIN diagnosa_ix_mst ix ON ix.diagnosa_ix_id = d.diagnosa_ix_id
            WHERE d.soap_id = %s
        """, (soap_id,))
        diagnosa9 = [
            {"id": r[0], "kode": r[1], "nama": r[2], "kelompok": r[3]} for r in cur.fetchall()
        ]

        # 4️⃣ Resep
        cur.execute("""
            SELECT d.detail_id,d.obat_id, o.nama_obat, d.qty_diminta, d.signa
            FROM eresep_detail d
            JOIN eresep_trx e ON e.eresep_id = d.eresep_id
            JOIN obat_mst o ON o.obat_id = d.obat_id
            WHERE e.soap_id = %s
        """, (soap_id,))
        resep = [
            {
                "detail_id": r[0],
        "id": r[1],
        "nama": r[2],
        "qty": r[3],
        "signa": r[4]
            } 
            for r in cur.fetchall()
        ]

        cur.close()
        conn.close()

        return jsonify({
            "success": True,
            "soap_id": row[0],
            "kunjungan_id": row[1],
            "tanggal_soap": row[2],
            "anamnesa": row[3],
            "alergi_obat": row[4],
            "alergi_makanan": row[5],
            "fisik": {
                "td_sistolik": row[6],
                "td_diastolik": row[7],
                "nadi": row[8],
                "rr": row[9],
                "suhu": row[10],
                "bb": row[11],
                "tb": row[12],
                "catatan_fisik": row[13]
            },
            "diagnosa10": diagnosa10,
            "diagnosa9": diagnosa9,
            "resep": resep
        })

    except Exception as e:
        print("[ERROR SOAP DETAIL]:", e)
        return jsonify({"success": False, "msg": "Gagal mengambil detail SOAP"}), 500

@soap_api.route("/api/klinik/soap/resep/check/<int:detail_id>", methods=["GET"])
def check_resep_delete(detail_id):
    conn = get_db()
    cur = conn.cursor()
    try:
        cur.execute("""
            SELECT e.penjualan_resep_id
            FROM eresep_detail d
            JOIN eresep_trx e ON d.eresep_id = e.eresep_id
            WHERE d.detail_id = %s
        """, (detail_id,))
        
        row = cur.fetchone()
        cur.close()
        conn.close()

        if not row:
            return jsonify({"success": False, "msg": "Data resep tidak ditemukan"}), 404

        if row[0] is not None:
            return jsonify({
                "success": False,
                "blocked": True,
                "msg": "Resep tidak dapat dihapus karena sudah diverifikasi farmasi."
            })

        return jsonify({"success": True, "blocked": False})

    except Exception as e:
        print("ERROR CHECK DELETE RESEP:", e)
        return jsonify({"success": False, "msg": "Gagal memeriksa resep"}), 500

@soap_api.route("/api/klinik/soap/resep/delete/<int:detail_id>", methods=["DELETE"])
def delete_resep(detail_id):
    conn = get_db()
    cur = conn.cursor()

    try:
        cur.execute("DELETE FROM eresep_detail WHERE detail_id = %s", (detail_id,))
        conn.commit()

        cur.close()
        conn.close()

        return jsonify({"success": True, "msg": "Resep berhasil dihapus"})

    except Exception as e:
        conn.rollback()
        print("ERROR DELETE RESEP:", e)
        return jsonify({"success": False, "msg": "Gagal menghapus resep"}), 500

@soap_api.route("/api/klinik/soap/update/<int:soap_id>", methods=["PUT"])
def update_soap(soap_id):
    data = request.get_json()

    try:
        conn = get_db()
        cur = conn.cursor()

        cur.execute("""
            UPDATE soap_trx
            SET tanggal_soap=%s
            WHERE soap_id=%s
        """, (data["tanggal_soap"], soap_id))

        cur.execute("""
            UPDATE soap_anamnesa_trx
            SET anamnesa=%s, alergi_obat=%s, alergi_makanan=%s
            WHERE soap_id=%s
        """, (
            data["anamnesa"], data["alergi_obat"], data["alergi_makanan"], soap_id
        ))

        cur.execute("""
            UPDATE soap_fisik_trx
            SET td_sistolik=%s, td_diastolik=%s, nadi=%s, rr=%s,
                suhu=%s, bb=%s, tb=%s, catatan_fisik=%s
            WHERE soap_id=%s
        """, (
            data["fisik"]["td_sistolik"], data["fisik"]["td_diastolik"], data["fisik"]["nadi"],
            data["fisik"]["rr"], data["fisik"]["suhu"], data["fisik"]["bb"],
            data["fisik"]["tb"], data["fisik"]["catatan_fisik"], soap_id
        ))

        # Hapus dan insert ulang diagnosa & resep
        cur.execute("DELETE FROM soap_diagnosa_icd10_trx WHERE soap_id=%s", (soap_id,))
        cur.execute("DELETE FROM soap_diagnosa_icd9_trx WHERE soap_id=%s", (soap_id,))
        cur.execute("DELETE FROM eresep_detail WHERE eresep_id IN (SELECT eresep_id FROM eresep_trx WHERE soap_id=%s)", (soap_id,))

        # Insert ulang diagnosa10
        for d in data["diagnosa10"]:
            cur.execute("""
                INSERT INTO soap_diagnosa_icd10_trx (soap_id, diagnosa_x_id, diagnosa_utama, kelompok)
                VALUES (%s, %s, %s, %s)
            """, (soap_id, d["id"], d["kelompok"] == "utama", d["kelompok"]))

        # Insert ulang diagnosa9
        for d in data["diagnosa9"]:
            cur.execute("""
                INSERT INTO soap_diagnosa_icd9_trx (soap_id, diagnosa_ix_id, diagnosa_utama, kelompok)
                VALUES (%s, %s, %s, %s)
            """, (soap_id, d["id"], d["kelompok"] == "utama", d["kelompok"]))

        # Insert ulang resep
        for r in data["resep"]:
            cur.execute("""
                INSERT INTO eresep_detail (eresep_id, obat_id, qty_diminta, signa)
                SELECT eresep_id, %s, %s, %s FROM eresep_trx WHERE soap_id=%s
            """, (r["id"], r["qty"], r["signa"], soap_id))

        conn.commit()
        cur.close()
        conn.close()

        return jsonify({"success": True, "msg": "SOAP berhasil diupdate"})

    except Exception as e:
        print("UPDATE SOAP ERROR:", e)
        conn.rollback()
        return jsonify({"success": False, "msg": "Gagal update SOAP"}), 500


@soap_api.route("/api/klinik/soap/lab/<int:soap_id>", methods=["GET"])
def soap_lab(soap_id):
    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        SELECT
            lp.lab_pemeriksaan_id,
            lp.nama_pemeriksaan,
            lj.nama_jenis AS kelompok_lab,
            lod.qty,
            lod.harga
        FROM lab_order_trx lot
        JOIN lab_order_detail lod
            ON lod.lab_order_id = lot.lab_order_id
        JOIN lab_pemeriksaan_mst lp
            ON lp.lab_pemeriksaan_id = lod.pemeriksaan_lab_id
        JOIN lab_jenis_pemeriksaan_mst lj
            ON lj.lab_jenis_pemeriksaan_id = lp.lab_jenis_pemeriksaan_id
        WHERE lot.soap_id = %s
        ORDER BY lj.nama_jenis, lp.nama_pemeriksaan
    """, (soap_id,))

    rows = cur.fetchall()
    cur.close()
    conn.close()

    return jsonify([
        {
            "pemeriksaan_lab_id": r[0],
            "nama": r[1],
            "kelompok": r[2],
            "qty": r[3],
            "harga": float(r[4])
        }
        for r in rows
    ])


