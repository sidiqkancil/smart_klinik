function openAddUser() {
    document.getElementById("modalAdd").style.display = "flex";
}

function closeAddUser() {
    document.getElementById("modalAdd").style.display = "none";
}

function closeEditUser() {
    document.getElementById("modalEdit").style.display = "none";
}

/* OPEN EDIT */
function openEditUser(id) {
    fetch(`/admin/users/get/${id}`)
        .then(res => res.json())
        .then(data => {

            document.getElementById("edit_id").value = data.users_id;
            document.getElementById("edit_username").value = data.username;
            document.getElementById("edit_pegawai_id").value = data.pegawai_id;
            document.getElementById("edit_role_id").value = data.role_id;
            document.getElementById("edit_status").value = data.status ? "true" : "false";
            document.getElementById("edit_password").value = "";

            document.getElementById("modalEdit").style.display = "flex";
        });
}

/* SAVE ADD */
document.getElementById("formAddUser")?.addEventListener("submit", function(e){
    e.preventDefault();
    const fd = new FormData(this);

    fetch("/admin/users/add", { method:"POST", body: fd })
        .then(r => r.json())
        .then(resp => { location.reload(); });
});

/* SAVE EDIT */
document.getElementById("formEditUser")?.addEventListener("submit", function(e){
    e.preventDefault();
    const fd = new FormData(this);

    fetch("/admin/users/edit", { method:"POST", body: fd })
        .then(r => r.json())
        .then(resp => { location.reload(); });
});

/* DELETE */
function deleteUser(id){
    if (!confirm("Yakin ingin menghapus user ini?")) return;

    fetch(`/admin/users/delete/${id}`, { method:"POST" })
        .then(r => r.json())
        .then(resp => {
            const row = document.getElementById(`row-${id}`);
            if (row) row.remove();
        });
}

/* FILTER */
function filterUser(){
    const u = document.getElementById("searchUsername").value.toLowerCase();
    const n = document.getElementById("searchNama").value.toLowerCase();

    document.querySelectorAll("#userTableBody tr").forEach(row => {
        const username = row.cells[0].innerText.toLowerCase();
        const nama = row.cells[1].innerText.toLowerCase();

        row.style.display = (username.includes(u) && nama.includes(n)) ? "" : "none";
    });
}
