// ====== STATE GLOBAL ======
let previousNext = [];
let firstLoad = true;

// Simpan nomor & waktu panggilan terakhir
window._lastNumber = null;
window._lastCallKey = null;


// ====== UNLOCK AUDIO VIDEO ======
function enableAudio() {
    const bgVideo = document.getElementById("bgVideo");
    if (!bgVideo) return;

    bgVideo.muted = false;
    bgVideo.play().catch(() => {});
    console.log("Audio unlocked!");
}

document.addEventListener("click", enableAudio, { once: true });
document.addEventListener("keydown", enableAudio, { once: true });


// ====== PLAY AUDIO TTS ======
async function playCallSound(current) {
    const bgVideo = document.getElementById("bgVideo");
    if (!bgVideo) return;

    try {
        const res = await fetch("/api/klinik/display/tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                nomor: current.nomor_antrian,
                nama: current.nama,
                ruangan: current.ruangan,
            }),
        });

        const data = await res.json();
        if (!data?.success || !data?.url) return;

        const audio = new Audio(data.url);
        audio.volume = 1.0;

        if (!bgVideo.paused) bgVideo.pause();
        bgVideo.muted = true;

        audio.play().catch(err => console.warn("Audio blocked:", err));

        audio.onended = () => {
            bgVideo.muted = false;
            bgVideo.play().catch(() => {});
        };

    } catch (err) {
        console.error("TTS ERROR:", err);
    }
}


// ====== LOAD DISPLAY & DETEKSI PANGGILAN BARU ======
async function loadDisplay() {
    let current;
    try {
        const resCurrent = await fetch("/api/klinik/display/antrian");
        current = await resCurrent.json();
    } catch {
        return;
    }

    const nowNumber = document.getElementById("nowNumber");
    const nowNama = document.getElementById("nowNama");
    const nowRM = document.getElementById("nowRM");
    const nowRuangan = document.getElementById("nowRuangan");
    const nowDokter = document.getElementById("nowDokter");
    const boxNow = document.querySelector(".box-now");
    const bgVideo = document.getElementById("bgVideo");

    if (!bgVideo || !boxNow) return;
    bgVideo.volume = 0.3;

    if (current && current.success && current.status === "DIPANGGIL") {

        // Gunakan last_call_at untuk mendeteksi recall
        const callKey =
            current.last_call_at ||
            `${current.nomor_antrian}-${current.status}`;

        if (firstLoad) {
            firstLoad = false;

            window._lastCallKey = callKey;
            window._lastNumber = current.nomor_antrian;

            boxNow.classList.add("hide-info");
            bgVideo.muted = false;
            bgVideo.play().catch(() => {});

        } else {

            if (window._lastCallKey !== callKey) {

                window._lastCallKey = callKey;
                window._lastNumber = current.nomor_antrian;

                // 🔊 Play on call NEW/RECALL
                playCallSound(current);

                boxNow.classList.add("show-info");
                boxNow.classList.remove("hide-info");

                nowNumber.classList.add("animate-change");
                setTimeout(() => nowNumber.classList.remove("animate-change"), 800);

                setTimeout(() => {
                    boxNow.classList.remove("show-info");
                    boxNow.classList.add("hide-info");
                    bgVideo.muted = false;
                    bgVideo.play().catch(() => {});
                }, 16000);
            }
        }

        nowNumber.innerText = current.nomor_antrian ?? "--";
        nowNama.innerText = current.nama ?? "-";
        nowRM.innerText = current.no_rm ?? "-";
        nowRuangan.innerText = `Ruangan ${current.ruangan ?? "-"}`;
        nowDokter.innerText = current.nama_dokter ?? "-";
    }

    // UPDATE LIST ANTRIAN
    try {
        const resNext = await fetch("/api/klinik/display/antrian/list");
        const next = await resNext.json();

        if (JSON.stringify(next) !== JSON.stringify(previousNext)) {
            previousNext = next;
            updateNextList(next);
        }
    } catch {}
}


// ====== UPDATE LIST ANTRIAN MENUNGGU ======
function updateNextList(next) {
    const nextList = document.getElementById("nextList");
    if (!nextList) return;

    nextList.innerHTML = `<div class="scroll-content"></div>`;
    const scrollContent = nextList.querySelector(".scroll-content");

    const grouped = next.reduce((acc, item) => {
        if (!acc[item.ruangan]) acc[item.ruangan] = [];
        acc[item.ruangan].push(item);
        return acc;
    }, {});

    Object.keys(grouped).forEach((ruangan) => {
        scrollContent.innerHTML += `<div class="queue-room-title">${ruangan}</div>`;
        grouped[ruangan].forEach((item) => {
            scrollContent.innerHTML += `
                <div class="queue-item">
                    <span class="queue-number">${item.nomor_antrian}</span>
                    <span class="queue-name">${item.nama}</span>
                    <span class="queue-rm">${item.no_rm}</span>
                    <div class="queue-line-2">
                        <span class="queue-status">${item.status}</span>
                    </div>
                </div>`;
        });
    });

    scrollContent.style.animation = "none";
    void scrollContent.offsetHeight;
    scrollContent.style.animation = "";
}


// ====== POLLING ======
setInterval(loadDisplay, 3000);
loadDisplay();
