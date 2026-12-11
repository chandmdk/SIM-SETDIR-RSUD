# Security Specification — SIM-SETDIR RSUD (Firestore Zero-Trust Rules)

## 1. Data Invariants
1. **Default Deny**: Seluruh path yang tidak didefinisikan secara eksplisit ditolak (`allow read, write: if false`).
2. **PII & Account Isolation (`/users/{userId}`)**:
   - Kata sandi plaintext TIDAK pernah disimpan di Firestore (hanya dikelola oleh Firebase Authentication).
   - Hanya pemilik (`request.auth.uid == userId`) atau Admin/Sekretaris aktif yang dapat membaca dokumen `/users/{userId}`.
   - Pengguna biasa dilarang keras membuat akun dengan peran tinggi (`SUPER_ADMIN`, `SEKRETARIS`, `DIREKTUR`) atau mengubah bidang `role`, `unitScope`, `bidangScope`, `seksiScope`, atau `active` miliknya sendiri.
   - Bootstrapped Super Admin (`chandramuhammadk@gmail.com`) WAJIB memiliki `request.auth.token.email_verified == true`.
3. **RBAC-Scoped Queries (`/requests/{requestId}`)**:
   - `SUPER_ADMIN`, `SEKRETARIS`, `DIREKTUR`: akses penuh seluruh tiket.
   - `KABID`: hanya tiket dengan `resource.data.bidang == user.bidangScope`.
   - `KASI`: hanya tiket dengan `resource.data.seksi == user.seksiScope`.
   - `UNIT`: hanya tiket dengan `resource.data.instalasi == user.unitScope`.
   - Pembuatan tiket wajib mencocokkan `ownerId == request.auth.uid`, `createdAt == request.time`, `updatedAt == request.time`, dan bagi `UNIT` wajib sesuai `unitScope`.
   - Pembaruan tiket terbagi dalam aksi berbasis peran (`KASI`, `KABID`, `SEKRETARIS`, `DIREKTUR`, atau `SUPER_ADMIN`) dengan `affectedKeys().hasOnly(...)` ketat.
   - **Terminal State Lock**: Tiket berstatus `stage == 'SELESAI'` tidak dapat diubah lagi oleh pengguna biasa (hanya `SUPER_ADMIN` / `SEKRETARIS` yang dapat membuka/mengoreksi kembali).
4. **Master Gate Subcollection (`/requests/{requestId}/auditLogs/{logId}`)**:
   - Wajib memverifikasi parent `/requests/{requestId}` via `get()` dan memastikan pengguna memiliki akses ke parent tersebut.
   - Audit log bersifat append-only (`allow update, delete: if false`).
5. **Archive Access Classification (`/archives/{archiveId}`)**:
   - `UNIT` hanya dapat membaca `tingkatAkses == 'Umum RS'`.
   - `KASI` & `KABID` hanya dapat membaca `tingkatAkses in ['Umum RS', 'Internal Bidang']`.
   - `DIREKTUR`, `SEKRETARIS`, `SUPER_ADMIN` dapat membaca termasuk `'Terbatas Direksi'`.
   - Dokumen arsip yang sudah berstatus `'Disahkan Direktur'` terkunci dari pengeditan non-admin.
6. **Temporal Integrity & Path Hardening**:
   - Semua ID dokumen wajib memenuhi `^[a-zA-Z0-9_\-]+$` (<= 128 karakter).
   - Semua string wajib memiliki batas `.size()` dan array wajib dibatasi jumlah elemennya (`auditTrail <= 30`, `linkedRequestIds <= 20`, `targetRoles <= 6`).

---

## 2. The "Dirty Dozen" Adversarial Payloads (Harus Menghasilkan `PERMISSION_DENIED`)

1. **P01 — Email Spoofing Attack (Admin tanpa `email_verified`)**:
   - Actor: `{ uid: "spoof1", token: { email: "chandramuhammadk@gmail.com", email_verified: false } }`
   - Target: `CREATE /users/spoof1` dengan `{ role: "SUPER_ADMIN", ... }`
2. **P02 — Self-Assigned Privilege Escalation**:
   - Actor: Staff `UNIT` (`uid: "u_igd"`) mencoba `UPDATE /users/u_igd` dengan `{ role: "SUPER_ADMIN" }`.
3. **P03 — PII Cross-User Snooping**:
   - Actor: Staff `UNIT` (`uid: "u_igd"`) mencoba `GET /users/u_direktur` atau `LIST /users`.
4. **P04 — Shadow Field Injection (Ghost Field)**:
   - Actor: Staff `UNIT` mencoba `CREATE /requests/RSUD-26-999` dengan menyisipkan field tak resmi `{ isApprovedByHack: true }`.
5. **P05 — Identity Spoofing (`ownerId` Palsu)**:
   - Actor: Staff `UNIT` (`uid: "u_igd"`) mencoba `CREATE /requests/RSUD-26-998` dengan `{ ownerId: "u_direktur" }`.
6. **P06 — Client Timestamp Forgery**:
   - Actor: Staff `UNIT` mencoba `CREATE /requests/RSUD-26-997` dengan `createdAt: Timestamp(2020-01-01)` (bukan `request.time`).
7. **P07 — Cross-Unit Scraping (`allow list` Bypass)**:
   - Actor: Staff `UNIT` (`unitScope: "Instalasi Gawat Darurat (IGD)"`) mencoba `LIST /requests` tanpa filter atau mengambil tiket `"Instalasi Farmasi"`.
8. **P08 — Role Boundary Violation (Kasi Menulis Disposisi Direktur)**:
   - Actor: `KASI` mencoba `UPDATE /requests/RSUD-26-001` pada field `disposisiDirektur` / `keputusanDirektur`.
9. **P09 — Terminal State Tampering (`SELESAI` Lock Bypass)**:
   - Actor: `KABID` mencoba `UPDATE /requests/RSUD-26-DONE` yang sudah berstatus `stage == "SELESAI"`.
10. **P10 — Resource Poisoning (ID Panjang & String 1MB)**:
    - Actor: Staff mencoba `CREATE /requests/<200-char-invalid-id$%>` atau mengisi `kendala` > 4000 karakter.
11. **P11 — Restricted Archive Leak (`Terbatas Direksi`)**:
    - Actor: `UNIT` atau `KASI` mencoba `GET /archives/ARS-DIREKSI` (`tingkatAkses: "Terbatas Direksi"`).
12. **P12 — Audit Log Tampering / Orphaned Audit Write**:
    - Actor: `KASI` mencoba `UPDATE` / `DELETE /requests/RSUD-26-001/auditLogs/log1` atau `CREATE /requests/NON_EXISTENT/auditLogs/log2`.
