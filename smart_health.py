from flask import Flask, send_from_directory
from config import Config

# Import Blueprint
from routes.auth_route import auth_bp
from routes.admin_route import admin_bp
from routes.pendaftaran_route import pendaftaran_bp
from routes.kasir_route import kasir_bp
from routes.klinik_route import klinik_bp
from routes.gudang_farmasi_route import gudang_farmasi_bp
from routes.apotek_route import apotek_bp
from routes.laboratorium_route import laboratorium_bp
# Import API
from routes.api.pendaftaran.pendaftaran_pasien import pendaftaran_pasien_api
from routes.api.pendaftaran.kunjungan_pasien import kunjungan_pasien_api
from routes.api.klinik.daftar_pasien import daftar_pasien
from routes.api.klinik.display_antrian import display_antrian_api
from routes.api.klinik.tts_antrian import tts_antrian_api
from routes.api.gudang_farmasi.penerimaan_obat import penerimaan_obat_api
from routes.api.gudang_farmasi.mutasi_obat import mutasi_obat_api
from routes.api.klinik.soap import soap_api
from routes.api.klinik.tarif import tarif
from routes.api.klinik.save_tindakan import save_tindakan_api
from routes.api.klinik.list_tindakan import list_tindakan_api
from routes.api.apotek.eresep import eresep_api
from routes.api.laboratorium.daftar_orderlab import orderlab_api
from routes.api.satu_sehat.dokter_satusehat import dokter_satusehat_api
from routes.api.satu_sehat.pasien_satusehat import pasien_satusehat_api
from routes.api.apotek.eresep_save import eresep_save_api
from routes.api.kasir.pembayaran_tagihan_pasien import pembayaran_tagihan_pasien_api
from routes.api.kasir.rincian_tagihan import rincian_tagihan_bp
from routes.api.kasir.print import print_kasir_bp
from routes.api.laporan.persediaan import laporan_persediaan_api
from routes.api.dashboard.pendaftaran_dashboard import dashboard_pendaftaran_api
from routes.api.laboratorium.verifikasi_lab import verifikasi_lab_bp


def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)

    # Route Static untuk Video 🎥
    @app.route("/static/video/<path:filename>")
    def serve_video(filename):
        return send_from_directory("static/video", filename)

    # Register Web Blueprint
    app.register_blueprint(auth_bp)
    app.register_blueprint(admin_bp, url_prefix="/admin")
    app.register_blueprint(pendaftaran_bp, url_prefix="/pendaftaran")
    app.register_blueprint(kasir_bp, url_prefix="/kasir")
    app.register_blueprint(klinik_bp, url_prefix="/klinik")
    app.register_blueprint(gudang_farmasi_bp, url_prefix="/gudang_farmasi")
    app.register_blueprint(apotek_bp, url_prefix="/apotek")
    app.register_blueprint(laboratorium_bp, url_prefix="/laboratorium")
    

    # Register API Blueprint
    app.register_blueprint(pendaftaran_pasien_api)
    app.register_blueprint(kunjungan_pasien_api)
    app.register_blueprint(daftar_pasien)
    app.register_blueprint(display_antrian_api)
    app.register_blueprint(tts_antrian_api)   # ⬅️ tambahkan ini
    app.register_blueprint(penerimaan_obat_api)
    app.register_blueprint(mutasi_obat_api)
    app.register_blueprint(soap_api)
    app.register_blueprint(tarif)
    app.register_blueprint(save_tindakan_api)
    app.register_blueprint(list_tindakan_api)
    app.register_blueprint(eresep_api)
    app.register_blueprint(dokter_satusehat_api)
    app.register_blueprint(pasien_satusehat_api)
    app.register_blueprint(eresep_save_api)
    app.register_blueprint(pembayaran_tagihan_pasien_api)
    # Ubah baris registrasi rincian_tagihan menjadi:
    app.register_blueprint(rincian_tagihan_bp)
    app.register_blueprint(print_kasir_bp)
    app.register_blueprint(laporan_persediaan_api)
    app.register_blueprint(dashboard_pendaftaran_api)
    app.register_blueprint(orderlab_api)
    app.register_blueprint(verifikasi_lab_bp)

    


    # Home
    @app.route("/")
    def home():
        return "Smart Health API Running"

    return app

import os

app = create_app()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8000))
    app.run(host="0.0.0.0", port=port)
