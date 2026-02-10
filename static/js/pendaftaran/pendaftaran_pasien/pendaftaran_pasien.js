function showLoading() {
    const loader = document.getElementById("loadingOverlay");
    if (loader) loader.style.display = "flex";
}

function hideLoading() {
    const loader = document.getElementById("loadingOverlay");
    if (loader) loader.style.display = "none";
}


function formatRupiah(angka) {
    return "Rp. " + Number(angka).toLocaleString("id-ID");
}

/* ============================================================
   HITUNG UMUR
============================================================ */
function hitungUmur(tglLahir) {
    if (!tglLahir) return "";
    
    const lahir = new Date(tglLahir);
    const now = new Date();

    let y = now.getFullYear() - lahir.getFullYear();
    let m = now.getMonth() - lahir.getMonth();
    let d = now.getDate() - lahir.getDate();

    if (d < 0) {
        m -= 1;
        d += new Date(now.getFullYear(), now.getMonth(), 0).getDate();
    }
    if (m < 0) {
        y -= 1;
        m += 12;
    }

    return `${y} tahun ${m} bulan ${d} hari`;
}


/* ============================================================
   DOCUMENT READY
============================================================ */
document.addEventListener("DOMContentLoaded", () => {

    /* ============================================================
       DOKTER DINAMIS BERDASARKAN RUANGAN
    ============================================================ */
    const ruangan   = document.querySelector("select[name='ruangan_id']");
    const dokter    = document.querySelector("select[name='dokter_id']");
    const caraBayar = document.querySelector("select[name='cara_bayar_id']");

    if (ruangan && dokter) {
        ruangan.addEventListener("change", () => {
            dokter.innerHTML = "<option value=''>-- Pilih Dokter --</option>";
            if (!ruangan.value) return;

            console.log("Fetch dokter untuk ruangan:", ruangan.value);

            fetch(`/api/pendaftaran/pasien/dokter?ruangan_id=${ruangan.value}`)
                .then(r => r.json())
                .then(list => {
                    console.log("List dokter:", list);

                    list.forEach(item => {
                        dokter.innerHTML += `<option value="${item.dokter_id}">${item.nama_dokter}</option>`;
                    });

                    if (list.length === 1) {
                        dokter.value = list[0].dokter_id;
                        caraBayar?.focus();
                    }
                })
                .catch(err => console.error("ERROR API dokter:", err));
        });
    }


    /* ============================================================
       UMUR REALTIME
    ============================================================ */
    const lahir      = document.getElementById("tanggal_lahir");
    const umurLabel  = document.getElementById("umur_label");
    const umurHidden = document.getElementById("umur_value");

    if (lahir && umurLabel && umurHidden) {
        const updateUmur = () => {
            const u = hitungUmur(lahir.value);
            console.log("Update umur:", u);
            umurLabel.textContent = u;
            umurHidden.value      = u;
        };
        lahir.addEventListener("input",  updateUmur);
        lahir.addEventListener("change", updateUmur);
        updateUmur();
    }


    /* ============================================================
       TGL KUNJUNGAN DEFAULT
    ============================================================ */
    const tgl = document.getElementById("tanggal_kunjungan");
    if (tgl) {
        const t   = new Date();
        const pad = v => String(v).padStart(2, "0");
        tgl.value = `${t.getFullYear()}-${pad(t.getMonth()+1)}-${pad(t.getDate())}T${pad(t.getHours())}:${pad(t.getMinutes())}`;
    }


    /* ============================================================
       NUMBER ONLY
    ============================================================ */
    document.querySelectorAll("input[data-number]").forEach(f => {
        f.addEventListener("input", () => {
            f.value = f.value.replace(/\D/g, "");
        });
    });


    /* ============================================================
       LOAD COMBOBOX OPTIONS
    ============================================================ */
    fetch("/api/pendaftaran/pasien/options")
        .then(res => res.json())
        .then(data => {
            console.log("Options loaded:", data);

            const fill = (name, list, key, label) => {
                const sel = document.querySelector(`select[name='${name}']`);
                if (!sel) return;

                sel.innerHTML = "<option value=''>-- Pilih --</option>";
                list?.forEach(item => {
                    sel.innerHTML += `<option value="${item[key]}">${item[label]}</option>`;
                });
            };

            fill("identitas_id",        data.identitas,        "identitas_id",        "nama_identitas");
            fill("pendidikan_id",       data.pendidikan,       "pendidikan_id",       "nama_pendidikan");
            fill("pekerjaan_id",        data.pekerjaan,        "pekerjaan_id",        "nama_pekerjaan");
            fill("statusperkawinan_id", data.statusperkawinan, "statusperkawinan_id", "nama_status");
            fill("agama_id",            data.agama,            "agama_id",            "nama_agama");
            fill("ruangan_id",          data.ruangan,          "ruangan_id",          "ruangan_nama");
            fill("dokter_id",           data.dokter,           "dokter_id",           "nama_dokter");
            fill("cara_bayar_id",       data.carabayar,        "cara_bayar_id",       "cara_bayar_nama");
            fill("kasuspenyakit_id",    data.kasuspenyakit,    "kasuspenyakit_id",    "kasuspenyakit_nama");
        })
        .catch(err => console.error("ERROR options:", err));


    /* ============================================================
       PENJAMIN DINAMIS BERDASARKAN CARA BAYAR
    ============================================================ */
    const penjamin     = document.querySelector("select[name='penjamin_id']");
    const kasusPenyakit = document.querySelector("select[name='kasuspenyakit_id']");

    if (caraBayar && penjamin) {
        caraBayar.addEventListener("change", () => {
            penjamin.innerHTML = "<option value=''>-- Pilih Penjamin --</option>";
            if (!caraBayar.value) return;

            console.log("Fetch penjamin untuk cara bayar:", caraBayar.value);

            fetch(`/api/pendaftaran/pasien/penjamin?cara_bayar_id=${caraBayar.value}`)
                .then(r => r.json())
                .then(list => {
                    console.log("List penjamin:", list);

                    list.forEach(item => {
                        penjamin.innerHTML += `<option value="${item.penjamin_id}">${item.penjamin_nama}</option>`;
                    });

                    if (list.length === 1) {
                        penjamin.value = list[0].penjamin_id;
                        kasusPenyakit?.focus();
                    }
                })
                .catch(err => console.error("ERROR API penjamin:", err));
        });
    }
async function loadAutoCharge() {
    const r = ruangan.value;
    const c = caraBayar.value;

    if (!r || !c) return;

    const res = await fetch(`/api/pendaftaran/pasien/auto_charge?ruangan_id=${r}&cara_bayar_id=${c}`);
    const data = await res.json();

    window._AUTO_CHARGE_LIST = data;

    const listBox = document.getElementById("ac_list");
    const totalBox = document.querySelector(".ac-total");

    listBox.innerHTML = "";

    let total = 0;

    data.forEach(t => {
        total += Number(t.harga);

        listBox.innerHTML += `
            <div class="ac-item">
                • <b>${t.nama}</b> — ${formatRupiah(t.harga)}
            </div>
        `;
    });

    totalBox.textContent = `Total: ${formatRupiah(total)}`;
}


ruangan.addEventListener("change", loadAutoCharge);
caraBayar.addEventListener("change", loadAutoCharge);


    /* ============================================================
       AUTOCOMPLETE NOMOR IDENTITAS
    ============================================================ */
    const nikInput = document.getElementById("input_nik");
    const nikBox   = document.getElementById("suggest_nik");

    if (nikInput && nikBox) {
        nikInput.addEventListener("input", () => {
            const s = nikInput.value.trim();
            console.log("Input NIK:", s);

            if (s.length < 3) {
                nikBox.style.display = "none";
                return;
            }

            console.log("Fetch autocomplete NIK...");

            const identitasSelect = document.querySelector("select[name='identitas_id']");
            const id = identitasSelect?.value || "";

            fetch(`/api/pendaftaran/pasien/search_pasien?search=${encodeURIComponent(s)}&identitas_id=${id}`)
                .then(r => r.json())
                .then(list => {
                    console.log("Search result:", list);

                    nikBox.innerHTML = "";
                    if (!list.length) {
                        nikBox.style.display = "none";
                        return;
                    }

                    list.forEach(item => {
                        const div = document.createElement("div");
                        div.textContent = item.label;
                        div.onclick = () => {
                            console.log("Selected pasien:", item);
                            nikInput.value = item.nomor_identitas;
                            document.getElementById("pasien_id").value = item.pasien_id;
                            nikBox.style.display = "none";
                            isiDataPasienLama(item.pasien_id);
                        };
                        nikBox.appendChild(div);
                    });

                    nikBox.style.display = "block";
                })
                .catch(err => {
                    console.error("ERROR search_pasien:", err);
                });
        });

        document.addEventListener("click", e => {
            if (!nikInput.contains(e.target) && !nikBox.contains(e.target)) {
                nikBox.style.display = "none";
            }
        });
        
    }

    /* ============================================================
   ENTER NIK → NAMA LENGKAP
============================================================ */
const namaLengkap = document.querySelector("textarea[name='nama_lengkap']");

if (nikInput && namaLengkap) {
    nikInput.addEventListener("keydown", (e) => {
        if (e.key !== "Enter") return;

        e.preventDefault();      // ⛔ jangan submit
        e.stopPropagation();    // ⛔ jangan naik ke form

        setTimeout(() => {
            namaLengkap.focus();
        }, 20);
    });
}

/* ============================================================
   ENTER NAMA LENGKAP → JENIS KELAMIN (KEYBOARD READY)
============================================================ */
const jenisKelamin = document.querySelector("select[name='jenis_kelamin']");

if (namaLengkap && jenisKelamin) {
    namaLengkap.addEventListener("keydown", (e) => {
        if (e.key !== "Enter") return;

        e.preventDefault();
        e.stopPropagation();

        setTimeout(() => {
            jenisKelamin.focus();
            // ⬇️ biar user langsung tau bisa pakai keyboard
            jenisKelamin.classList.add("focus-highlight");
        }, 20);
    });
}

/* ============================================================
   ENTER JENIS KELAMIN → TEMPAT LAHIR
============================================================ */
const tempatLahir = document.querySelector("input[name='tempat_lahir']");

if (jenisKelamin && tempatLahir) {
    jenisKelamin.addEventListener("keydown", (e) => {
        if (e.key !== "Enter") return;

        e.preventDefault();      // ⛔ jangan submit form
        e.stopPropagation();    // ⛔ stop bubbling

        setTimeout(() => {
            tempatLahir.focus();
            tempatLahir.select(); // opsional: langsung siap ketik
        }, 20);
    });
}

/* ============================================================
   ENTER TEMPAT LAHIR → TANGGAL LAHIR
============================================================ */
const tanggalLahir = document.getElementById("tanggal_lahir");

if (tempatLahir && tanggalLahir) {
    tempatLahir.addEventListener("keydown", (e) => {
        if (e.key !== "Enter") return;

        e.preventDefault();      // ⛔ jangan submit
        e.stopPropagation();

        setTimeout(() => {
            tanggalLahir.focus();

            // opsional: langsung buka picker (kalau browser support)
            if (typeof tanggalLahir.showPicker === "function") {
                tanggalLahir.showPicker();
            }
        }, 20);
    });
}

/* ============================================================
   ENTER TANGGAL LAHIR → ALAMAT
============================================================ */
const alamat = document.querySelector("textarea[name='alamat']");

if (tanggalLahir && alamat) {
    tanggalLahir.addEventListener("keydown", (e) => {
        if (e.key !== "Enter") return;

        e.preventDefault();      // ⛔ jangan submit form
        e.stopPropagation();

        setTimeout(() => {
            alamat.focus();
        }, 20);
    });
}

/* ============================================================
   ENTER ALAMAT → KELURAHAN
============================================================ */
const kelurahanInput = document.getElementById("kelurahan_input");

if (alamat && kelurahanInput) {
    alamat.addEventListener("keydown", (e) => {
        if (e.key !== "Enter") return;

        e.preventDefault();      // ⛔ jangan newline
        e.stopPropagation();

        setTimeout(() => {
            kelurahanInput.focus();
            kelurahanInput.select(); // opsional
        }, 20);
    });
}

/* ============================================================
   AUTOCOMPLETE KELURAHAN (KEYBOARD READY)
============================================================ */
const kelHidden = document.getElementById("kelurahan_id");
const kelInput  = document.getElementById("kelurahan_input");
const kelBox    = document.getElementById("kelurahan_suggestions");
let kelIndex    = -1;

if (kelInput && kelBox) {

    // ===== FETCH & RENDER =====
    kelInput.addEventListener("input", () => {
        const s = kelInput.value.trim();
        kelIndex = -1;

        if (!s) {
            kelBox.style.display = "none";
            return;
        }

        fetch(`/api/pendaftaran/pasien/kelurahan?search=${encodeURIComponent(s)}`)
            .then(r => r.json())
            .then(list => {

                kelBox.innerHTML = "";
                if (!list.length) {
                    kelBox.style.display = "none";
                    return;
                }

                list.forEach((item, idx) => {
                    const div = document.createElement("div");
                    div.textContent = item.label;

                    div.addEventListener("mouseenter", () => {
                        setKelActive(idx);
                    });

                    div.addEventListener("click", () => {
                        selectKelurahan(item);
                    });

                    kelBox.appendChild(div);
                });

                kelBox.style.display = "block";
            });
    });

    // ===== KEYBOARD NAVIGATION =====
    kelInput.addEventListener("keydown", (e) => {
        if (kelBox.style.display !== "block") return;

        const items = kelBox.querySelectorAll("div");
        if (!items.length) return;

        if (e.key === "ArrowDown") {
            e.preventDefault();
            kelIndex = (kelIndex + 1) % items.length;
            setKelActive(kelIndex);
        }

        if (e.key === "ArrowUp") {
            e.preventDefault();
            kelIndex = (kelIndex - 1 + items.length) % items.length;
            setKelActive(kelIndex);
        }

        if (e.key === "Enter") {
            e.preventDefault();
            if (kelIndex >= 0) {
                items[kelIndex].click();
            }
        }

        if (e.key === "Escape") {
            kelBox.style.display = "none";
            kelIndex = -1;
        }
    });

    // ===== CLICK OUTSIDE =====
    document.addEventListener("click", (e) => {
        if (!kelInput.contains(e.target) && !kelBox.contains(e.target)) {
            kelBox.style.display = "none";
            kelIndex = -1;
        }
    });

    // ===== HELPERS =====
    function setKelActive(idx) {
        const items = kelBox.querySelectorAll("div");
        items.forEach((el, i) => {
            el.classList.toggle("active", i === idx);
        });
    }

    function selectKelurahan(item) {
        kelInput.value  = item.label;
        kelHidden.value = item.kelurahan_id;
        kelBox.style.display = "none";
        kelIndex = -1;

        // ⬇️ LANJUT KE PENDIDIKAN
        setTimeout(() => {
            const pendidikan = document.querySelector("select[name='pendidikan_id']");
            pendidikan?.focus();
            pendidikan?.dispatchEvent(
                new MouseEvent("mousedown", { bubbles: true })
            );
        }, 50);
    }
}
/* ============================================================
   ENTER FLOW KOLOM KANAN (STOP DI RUANGAN)
============================================================ */
(function () {

    const flow = [
        'select[name="pendidikan_id"]',
        'select[name="pekerjaan_id"]',
        'select[name="statusperkawinan_id"]',
        'select[name="agama_id"]',
        'select[name="golongan_darah"]',
        'input[name="no_telepon"]',
        'input[name="email"]',
        'input[name="nama_ibu"]',
        'input[name="nama_penanggung_jawab"]',
        'input[name="hp_penanggung_jawab"]',
        'select[name="ruangan_id"]'
    ];

    const elements = flow
        .map(sel => document.querySelector(sel))
        .filter(Boolean);

    elements.forEach((el, idx) => {
        el.addEventListener("keydown", (e) => {
            if (e.key !== "Enter") return;

            e.preventDefault();
            e.stopPropagation();

            // ⛔ STOP di Ruangan / Poli
            if (idx === elements.length - 1) {
                el.blur();
                return;
            }

            const next = elements[idx + 1];

            setTimeout(() => {
                next.focus();

                // auto open kalau SELECT
                if (next.tagName === "SELECT") {
                    next.dispatchEvent(
                        new MouseEvent("mousedown", { bubbles: true })
                    );
                }
            }, 30);
        });
    });

})();



    /* ============================================================
       AUTO UPPERCASE
    ============================================================ */
    document.querySelectorAll("input, textarea").forEach(field => {
        const type = field.type;
        if (
            type === "email" || type === "password" ||
            type === "date"  || type === "datetime-local" ||
            field.hasAttribute("data-number")
        ) return;

        field.addEventListener("input", () => {
            const pos = field.selectionStart;
            field.value = field.value.toUpperCase();
            field.setSelectionRange(pos, pos);
        });
    });


    /* ============================================================
       VALIDASI REQUIRED FIELD
    ============================================================ */
    function showTooltip(field, msg) {
        document.querySelectorAll(".tooltip-error").forEach(t => t.remove());

        const tooltip = document.createElement("div");
        tooltip.className = "tooltip-error";
        tooltip.innerHTML = `<span class="icon">⚠</span> ${msg}`;

        const rect = field.getBoundingClientRect();
        tooltip.style.top  = `${rect.bottom + window.scrollY + 6}px`;
        tooltip.style.left = `${rect.left   + window.scrollX}px`;

        document.body.appendChild(tooltip);
    }

    function validateRequiredFields() {
        const fields = document.querySelectorAll("[data-required]");
        let firstInvalid = null;

        fields.forEach(f => f.classList.remove("invalid-field"));
        fields.forEach(f => {
            if (!f.value.trim() && !firstInvalid) {
                firstInvalid = f;
                f.classList.add("invalid-field");
            }
        });

        if (firstInvalid) {
            showTooltip(firstInvalid, "Harap isi field ini!");
            firstInvalid.scrollIntoView({ behavior: "smooth", block: "center" });
            firstInvalid.focus();
            return false;
        }
        return true;
    }

    document.querySelectorAll("[data-required]").forEach(field => {
        field.addEventListener("input", () => {
            field.classList.remove("invalid-field");
            document.querySelectorAll(".tooltip-error").forEach(t => t.remove());
        });
    });


    /* ============================================================
       CEK DUPLIKAT PASIEN
    ============================================================ */
    async function cekDuplikatPasien(fd) {
        const data = {
            nama_lengkap:   fd.get("nama_lengkap"),
            tanggal_lahir:  fd.get("tanggal_lahir"),
            nama_ibu:       fd.get("nama_ibu"),
            jenis_kelamin:  fd.get("jenis_kelamin"),
        };

        const resp = await fetch("/api/pendaftaran/pasien/cek_duplikat", {
            method:  "POST",
            headers: { "Content-Type": "application/json" },
            body:    JSON.stringify(data)
        });

        return await resp.json();
    }


/* ============================================================
   SUBMIT FORM — PASIEN + KUNJUNGAN (FINAL FIX)
============================================================ */
const formPasien    = document.getElementById("formAddPasien");
const formKunjungan = document.getElementById("formAddKunjungan");

if (formKunjungan && formPasien) {

    formKunjungan.addEventListener("submit", async function (e) {
        e.preventDefault();

        showLoading(); // ⬅️ tampilkan loading

        // ❗ VALIDASI — kalau gagal, loading harus hilang
        if (!validateRequiredFields()) {
            hideLoading();
            return;
        }

        const fd  = new FormData(formPasien);
        const fdK = new FormData(formKunjungan);

        for (const [k, v] of fdK.entries()) fd.set(k, v);

        const umurHidden = document.getElementById("umur_value");
        if (umurHidden) fd.set("umur", umurHidden.value);

        const pasienID = fd.get("pasien_id");

        /* ============================================================
           CEK DUPLIKAT PASIEN
        ============================================================ */
        if (!pasienID) {
            const duplikat = await cekDuplikatPasien(fd);

            if (duplikat.found) {
                hideLoading(); // ✅ WAJIB: matikan overlay sebelum Swal
                
                const result = await Swal.fire({
                    title: "<b>DATA PASIEN SUDAH ADA!</b>",
                    html: `
                        <div style="text-align:left;font-size:15px">
                            <strong>No RM:</strong> ${duplikat.no_rm}<br>
                            <strong>Nama:</strong> ${duplikat.nama_lengkap}<br>
                            <strong>Alamat:</strong> ${duplikat.alamat}<br><br>
                            Apakah pasien ini dicatat sebagai 
                            <b>PASIEN LAMA</b>?<br><br>
                            Jika <b>YA</b> → langsung simpan kunjungan.<br>
                            Jika <b>BATAL</b> → kembali ke form.
                        </div>
                    `,
                    icon: "warning",
                    confirmButtonText: "Ya, pasien lama",
                    cancelButtonText:  "Batal",
                    reverseButtons:     true,
                    showCancelButton:   true,
                    width: 480
                });

                // ❗ Jika user BATAL → loading dimatikan
                if (!result.isConfirmed) {
                    hideLoading();
                    return;
                }
                 showLoading(); // ✅ hidupkan lagi SETELAH user klik YA

                // User pilih YA → set pasien lama
                fd.set("pasien_id", duplikat.pasien_id);
                document.getElementById("input_nik").disabled          = true;
                document.querySelector("input[name='no_rm']").readOnly = true;
            }
        }

        console.log("📌 Simpan data...");

        /* ============================================================
           REQUEST KE BACKEND
        ============================================================ */
        fetch("/api/pendaftaran/pasien/kunjungan/save", {
            method: "POST",
            body: fd
        })
        .then(async (resp) => {
            const res = await resp.json();

            hideLoading(); // ⬅️ loading hilang setelah selesai
            if (res.status === "blocked") {
                const tgl = new Date(res.tanggal_kunjungan).toLocaleString("id-ID", {
                    day: "2-digit",
                    month: "long",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit"
                });
                await Swal.fire({
                    icon: "warning", // ⚠️ TANDA SERU
                    title: "Kunjungan Masih Aktif",
                    html: `
                    <div style="text-align:left;font-size:15px">
                    <p><b>Nomor Kunjungan</b><br>${res.nomor_kunjungan}</p>
                    <p><b>Tanggal Kunjungan</b><br>${tgl}</p>
                    <p><b>Ruangan / Poli</b><br>${res.ruangan}</p>
                    <hr>
                    <p style="margin:0">
                    Pasien masih memiliki kunjungan aktif.<br>
                    <b>Harap selesaikan kunjungan tersebut terlebih dahulu.</b>
                    </p>
                    </div>
                    `,
                    confirmButtonText: "OK"
                });
                return;
            }

            if (!resp.ok) throw new Error(res.message);

            await Swal.fire({
                icon: "success",
                title: "Berhasil Menyimpan!",
                html: `
                    <strong>No. RM:</strong> ${res.nomor_rm}<br>
                    <strong>No. Kunjungan:</strong> ${res.nomor_kunjungan}<br>
                    <strong>No. Antrian:</strong> ${res.nomor_antrian ?? "-"}
                `,
                confirmButtonText: "OK"
            });

            document.getElementById("pasien_id").value = res.pasien_id;
            document.getElementById("kunjungan_id").value = res.kunjungan_id;

            document.querySelector("input[name='no_rm']").value   = res.nomor_rm;
            document.querySelector("input[name='no_rm']").readOnly = true;

            /* ============================================================
               AUTO SIMPAN TINDAKAN AUTO CHARGE
            ============================================================ */
            if (window._AUTO_CHARGE_LIST?.length) {

                const tglKunjungan = document.querySelector("input[name='tanggal_kunjungan']").value;
                const tglTindakan  = tglKunjungan.replace("T", " ") + ":00";

                await fetch("/api/klinik/tindakan/save", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        kunjungan_id: res.kunjungan_id,
                        tindakan: window._AUTO_CHARGE_LIST.map(t => ({
                            id: t.id,
                            kelas_pelayanan_id: t.kelas_pelayanan_id,
                            cara_bayar_id: caraBayar.value,
                            penjamin_id: document.querySelector("select[name='penjamin_id']").value || null,
                            ruangan_id: ruangan.value,
                            instalasi_id: 1,
                            dokter_id: document.querySelector("select[name='dokter_id']").value,
                            qty: 1,
                            tanggal: tglTindakan
                        }))
                    })
                });
            }

            /* ============================================================
               CETAK KARTU
            ============================================================ */
            window.open(
                `/api/pendaftaran/pasien/print/kartu_kunjungan?pasien_id=${res.pasien_id}&kunjungan_id=${res.kunjungan_id}`,
                "_blank"
            );

            /* ============================================================
               Kunci semua field
            ============================================================ */
            document.querySelectorAll("input, textarea, select").forEach(el => {
                el.setAttribute("data-locked", "true");
                el.readOnly = true;
            });

            const submitBtn = document.querySelector("#formAddKunjungan button[type='submit']");
            if (submitBtn) submitBtn.disabled = true;

            document.getElementById("btnPrintKunjungan").disabled = false;
            document.getElementById("btnPrintPasien").disabled    = false;

            console.log("📌 Form berhasil dikunci setelah penyimpanan");
        })
        .catch(err => {
            hideLoading(); // ⬅️ LOADING HILANG MESKI ERROR
            console.error("❌ ERROR SAVE:", err);
            Swal.fire("Error!", err.message, "error");
        });
    });
}


   /* ============================================================
   AUTOCOMPLETE NO RM (KEYBOARD READY)
============================================================ */
const rmInput = document.querySelector("input[name='no_rm']");
let rmBox     = document.createElement("div");
let rmIndex   = -1;

if (rmInput) {

    rmBox.className = "suggest-box";
    rmInput.parentNode.appendChild(rmBox);

    // ===== FETCH & RENDER LIST =====
    rmInput.addEventListener("input", () => {
        const s = rmInput.value.trim();
        rmIndex = -1;

        if (s.length < 3) {
            rmBox.style.display = "none";
            return;
        }

        fetch(`/api/pendaftaran/pasien/search_rm?search=${encodeURIComponent(s)}`)
            .then(r => r.json())
            .then(list => {

                rmBox.innerHTML = "";

                if (!list.length) {
                    rmBox.style.display = "none";
                    return;
                }

                list.forEach((item, idx) => {
                    const div = document.createElement("div");
                    div.textContent = item.label;

                    div.addEventListener("mouseenter", () => {
                        setActive(idx);
                    });

                    div.addEventListener("click", () => {
                        selectItem(item);
                    });

                    rmBox.appendChild(div);
                });

                rmBox.style.display = "block";
            });
    });

    // ===== KEYBOARD NAVIGATION =====
    rmInput.addEventListener("keydown", (e) => {
        if (rmBox.style.display !== "block") return;

        const items = rmBox.querySelectorAll("div");
        if (!items.length) return;

        if (e.key === "ArrowDown") {
            e.preventDefault();
            rmIndex = (rmIndex + 1) % items.length;
            setActive(rmIndex);
        }

        if (e.key === "ArrowUp") {
            e.preventDefault();
            rmIndex = (rmIndex - 1 + items.length) % items.length;
            setActive(rmIndex);
        }

        if (e.key === "Enter") {
            e.preventDefault();
            if (rmIndex >= 0) {
                items[rmIndex].click();
            }
        }

        if (e.key === "Escape") {
            rmBox.style.display = "none";
            rmIndex = -1;
        }
    });

    // ===== CLICK OUTSIDE =====
    document.addEventListener("click", (e) => {
        if (!rmInput.contains(e.target) && !rmBox.contains(e.target)) {
            rmBox.style.display = "none";
            rmIndex = -1;
        }
    });

    // ===== HELPERS =====
    function setActive(idx) {
        const items = rmBox.querySelectorAll("div");
        items.forEach((el, i) => {
            el.classList.toggle("active", i === idx);
        });
    }

    function selectItem(item) {
    rmInput.value = item.no_rm;
    document.getElementById("pasien_id").value = item.pasien_id;
    rmBox.style.display = "none";
    rmIndex = -1;

    isiDataPasienLama(item.pasien_id);

    // ⬇️ PINDAH FOKUS KE NOMOR IDENTITAS
    setTimeout(() => {
        const nik = document.getElementById("input_nik");
        nik?.focus();
        nik?.select(); // opsional: langsung seleksi teks
    }, 50);
}
}




    /* ============================================================
       LOAD DATA PASIEN LAMA
    ============================================================ */
    function isiDataPasienLama(id) {
        console.log("Load detail pasien:", id);

        fetch(`/api/pendaftaran/pasien/cari_pasien?pasien_id=${id}`)
            .then(r => r.json())
            .then(p => {
                console.log("Detail pasien:", p);
                if (!p.found) return;

                const noRM        = document.querySelector("input[name='no_rm']");
                const identitasSel= document.querySelector("select[name='identitas_id']");
                const nik         = document.getElementById("input_nik");

                noRM.value   = p.no_rm;
                noRM.disabled= true;

                identitasSel.value = p.identitas_id;

                nik.value = p.nomor_identitas;
                nik.readOnly = false;        // ✅ BOLEH DIKETIK
                nik.disabled = false;        // ✅ PASTIKAN IKUT SUBMIT


                document.querySelector("textarea[name='nama_lengkap']").value           = p.nama_lengkap;
                document.querySelector("select[name='jenis_kelamin']").value            = p.jenis_kelamin;
                document.querySelector("input[name='tempat_lahir']").value              = p.tempat_lahir;
                document.querySelector("input[name='tanggal_lahir']").value             = p.tanggal_lahir;
                document.querySelector("textarea[name='alamat']").value                 = p.alamat;
                document.querySelector("select[name='pendidikan_id']").value            = p.pendidikan_id;
                document.querySelector("select[name='pekerjaan_id']").value             = p.pekerjaan_id;
                document.querySelector("select[name='statusperkawinan_id']").value      = p.statusperkawinan_id;
                document.querySelector("select[name='agama_id']").value                 = p.agama_id;
                document.querySelector("select[name='golongan_darah']").value           = p.golongan_darah;
                document.querySelector("input[name='no_telepon']").value                = p.no_telepon;
                document.querySelector("input[name='nama_ibu']").value                  = p.nama_ibu;

                kelHidden.value = p.kelurahan_id   || "";
                kelInput.value  = p.kelurahan_label|| "";

                lahir.dispatchEvent(new Event("input"));
            });
    }

// === PRINT KARTU KUNJUNGAN ===
document.getElementById("btnPrintKunjungan").addEventListener("click", () => {
    const pasienID = document.getElementById("pasien_id").value;
    const kunjunganID = document.getElementById("kunjungan_id").value;

    if (!pasienID || !kunjunganID) {
        Swal.fire("Oops!", "Data belum lengkap untuk cetak kartu!", "warning");
        return;
    }

    window.open(
        `/api/pendaftaran/pasien/print/kartu_kunjungan?pasien_id=${pasienID}&kunjungan_id=${kunjunganID}`,
        "_blank"
    );
});

// === PRINT KARTU PASIEN ===
document.getElementById("btnPrintPasien").addEventListener("click", () => {
    const pasienID = document.getElementById("pasien_id").value;

    if (!pasienID) {
        Swal.fire("Oops!", "Data pasien belum tersedia!", "warning");
        return;
    }

    window.open(
        `/api/pendaftaran/pasien/print/kartu_pasien?pasien_id=${pasienID}`,
        "_blank"
    );
});

// === TOMBOL BATAL RESET TOTAL ===
document.querySelector(".btn-secondary").addEventListener("click", async (e) => {
    e.preventDefault();

    const r = await Swal.fire({
        title: "Reset FORM?",
        text: "Semua data yang sudah diisi akan hilang!",
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "Ya, Reset!",
        cancelButtonText: "Tidak",
    });

    if (r.isConfirmed) {
        window.location.reload();
    }
});

//==========UNTUK FORM BRIDGING BPJS=================//
const caraBayarSelect = document.querySelector("select[name='cara_bayar_id']");
const bpjsBox = document.getElementById("bpjs_bridging_box");

caraBayarSelect.addEventListener("change", () => {
    if (caraBayarSelect.value === "3") {
        bpjsBox.style.display = "block";
    } else {
        bpjsBox.style.display = "none";
    }
});



}); // END DOMContentLoaded


document.addEventListener("DOMContentLoaded", function () {
    
    // Ambil elemen input tanggal
    const tglSEP = document.querySelector("input[name='tanggal_sep']");
    if (tglSEP) {

        // Waktu lokal Indonesia (WIB)
        const today = new Date().toLocaleDateString("en-CA", {
            timeZone: "Asia/Jakarta"
        });

        tglSEP.value = today; // Set default
    }

});


