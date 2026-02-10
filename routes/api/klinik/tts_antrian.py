from flask import Blueprint, request, jsonify, current_app, url_for
from gtts import gTTS
import os
import time

tts_antrian_api = Blueprint("tts_antrian_api", __name__)

# ---------- helper: angka -> kata (Indonesia) ----------
SATUAN = [
    "", "satu", "dua", "tiga", "empat",
    "lima", "enam", "tujuh", "delapan", "sembilan"
]

def terbilang(n: int) -> str:
    angka = ["", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan"]

    n = int(n)

    if n < 10:
        return angka[n]

    if n == 10:
        return "sepuluh"

    if n == 11:
        return "sebelas"

    if n < 20:
        return angka[n - 10] + " belas"

    if n < 100:
        puluh = n // 10
        sisa = n % 10
        return angka[puluh] + " puluh" + (" " + terbilang(sisa) if sisa else "")

    if n < 200:
        return "seratus" + (" " + terbilang(n - 100) if n > 100 else "")

    if n < 1000:
        ratus = n // 100
        sisa = n % 100
        return angka[ratus] + " ratus" + (" " + terbilang(sisa) if sisa else "")

    if n < 2000:
        return "seribu" + (" " + terbilang(n - 1000) if n > 1000 else "")

    if n < 10000:
        ribu = n // 1000
        sisa = n % 1000
        return angka[ribu] + " ribu" + (" " + terbilang(sisa) if sisa else "")

    # Untuk angka yg lebih besar, fallback agar tidak rekursi looping
    return str(n)


@tts_antrian_api.route("/api/klinik/display/tts", methods=["POST"])
def generate_tts_antrian():
    try:
        data = request.get_json() or {}
        print("📥 REQUEST:", data)  # DEBUG

        nomor = data.get("nomor")
        nama = (data.get("nama") or "").strip().title()
        ruangan = (data.get("ruangan") or "").strip().title()

        if not nomor or not nama or not ruangan:
            print("❌ Data tidak lengkap")
            return jsonify({"success": False}), 400

        nomor_int = int(nomor)
        text = (
            f"Nomor antrian {terbilang(nomor_int)}. "
            f"atas nama {nama}. dipersilakan ke {ruangan}."
        )

        audio_dir = os.path.join(current_app.static_folder, "audio", "generated")
        os.makedirs(audio_dir, exist_ok=True)

        filename = f"call_{nomor}_{int(time.time())}.mp3"
        filepath = os.path.join(audio_dir, filename)
        print("🎧 SIMPAN SUARA:", filepath)

        # GENERATE TTS
        tts = gTTS(text=text, lang="id")
        tts.save(filepath)

        url = url_for("static", filename=f"audio/generated/{filename}", _external=False)
        print("✅ DONE:", url)
        return jsonify({"success": True, "url": url})

    except Exception as e:
        print("🔥 ERROR TTS:", e)  # <--- CEK DISINI !!
        return jsonify({"success": False, "message": str(e)}), 500

    # Batas maksimum file
    MAX_FILES = 8
    files = sorted(
        [os.path.join(audio_dir, f) for f in os.listdir(audio_dir)],
        key=os.path.getmtime
    )
    while len(files) > MAX_FILES:
        try:
            os.remove(files[0])
        except:
            pass
        files.pop(0)

    url = url_for("static", filename=f"audio/generated/{filename}", _external=False)
    return jsonify({"success": True, "url": url})
