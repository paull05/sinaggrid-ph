# Gabay sa Buong Capstone Flow (Mula Title Hanggang Final Hardbound)

Para hindi ka malito sa aktwal na proseso ng Capstone sa college (IT / CS / CpE), ito ang kumpletong step-by-step flow at kung aling files ng **SinagGrid PH** ang gagamitin mo sa bawat stage.

---

## Stage 1: Title & Proposal Defense (Chapters 1–3)
**Ano ang nangyayari dito:**
Ipapasa at ipapaliwanag ninyo sa panel kung ano ang problema, bakit mahalaga ang system, at paano ninyo ito bubuuin.

**Ano ang kailangan mong i-ready:**
1. Buksan ang `docs/printable/CAPSTONE_MANUSCRIPT_PRINT.html` sa Chrome/Edge, i-fill up ang **Group Members, School, Course, Adviser**, at i-print / Save as PDF ang **Title Page + Abstract + Chapters 1–3**.
2. Ipakita sa slides ang **System Architecture at Database ERD** mula sa `docs/ARCHITECTURE_AND_ERD.md`.
3. Ipakita ang **Hardware Pinout & Bill of Materials** mula sa `WIRING_GUIDE.md` at Chapter 3.

---

## Stage 2: System Testing & Survey Gathering (Chapter 4 Data)
**Ano ang nangyayari dito:**
Bago ang Final Defense, kailangan may patunay na gumagana ang system at na-evaluate ng mga totoong users/IT experts.

**Ano ang gagawin mo:**
1. **System & Security Verification:** Patakbuhin sa VS Code terminal ang:
   ```powershell
   npm run verify
   ```
   I-screenshot ang `9 passed` Vitest results — ito ang patunay ng automated testing ninyo sa Chapter 4.
2. **ISO/IEC 25010 Evaluation Survey:**
   - I-print ang `docs/printable/ISO_25010_EVALUATION_AND_FORMS.html` (Form 1: Evaluation Questionnaire).
   - Magpa-rate sa **IT Experts / Instructors (3–5)** at **End-Users (10–20)** pagkatapos nilang subukan ang `http://localhost:5174` (o ang live Vercel/Render link).
   - I-compute ang **Weighted Mean** bawat characteristic (`4.21–5.00 = Highly Acceptable / Strongly Agree`) at ilagay sa Chapter 4 table ng manuscript.

---

## Stage 3: Night Before Final Defense (Preparation Checklist)
1. **I-test ang Offline Local Fallback:** Patakbuhin ang `npm run dev` sa laptop (`http://localhost:5174`). Dahil naka-embedded `PGlite`, gagana ang buong system kahit walang Wi-Fi sa defense room.
2. **I-install bilang Desktop/Mobile App:** Sa Chrome/Edge, i-click ang **Install App** button sa top bar ng SinagGrid PH para mukhang native standalone application habang nagde-demo.
3. **I-print ang Mga Dokumento:**
   - **3–4 copies** ng Manuscript (`docs/printable/CAPSTONE_MANUSCRIPT_PRINT.html`) — tig-isa ang panelists at adviser.
   - **3 copies** ng Panel Revision Sheet & Defense Checklist (`docs/printable/ISO_25010_EVALUATION_AND_FORMS.html`).
   - **1 copy** ng `WIRING_GUIDE.md` o ESP32 pinout kung may hardware inspection.
4. **Backup Video:** Mag-record ng 2-minute screen recording ng working demo sakaling magloko ang projector/cable.

---

## Stage 4: Araw ng Final Oral Defense (Actual Flow sa Loob ng Room)
Karaniwang **30–45 minuto** ang buong defense:

1. **Setup (2–3 mins):** Ikabit ang laptop sa projector, siguraduhing bukas na ang `http://localhost:5174` (naka-sign in o nasa Login screen), at kung may physical ESP32 hardware, i-power on at siguraduhing safe 5V–12V DC prototype lang ang nakakabit.
2. **Presentation of Slides (10–12 mins):**
   - Slide 1: Title & Group Members
   - Slide 2–3: Problem Statement & Objectives (bakit brownout + typhoon sa Pilipinas ang focus)
   - Slide 4: System Architecture & 3-Tier Hysteresis Diagram
   - Slide 5: Hardware Setup & Security Controls (`scrypt`, `HttpOnly` JWT, RBAC, `SHA-256` Device Keys)
   - Slide 6: Summary ng Test Results (`9/9` automated tests + ISO/IEC 25010 survey results)
3. **Live System Demo (5 mins):** Sundin ang exact script sa `docs/DEFENSE_AND_DEMO_GUIDE.md`:
   - Multi-project workspace switcher & login/passkey
   - Natural Earth PH Live Map + clickable Solar House Twin + 2.4" TFT HUD
   - **Simulate → Brownout 32%** (ipakita ang auto-shedding ng Tier 2 & 3 habang buhay ang Tier 1)
   - **Weather Guard** (12h forecast + Storm Reserve sync)
   - **Executive PDF Report** (SHA-256 fingerprint + PH DOE `0.7122 kg CO₂e/kWh`)
   - **Viewer RBAC Proof** (ipakitang naka-`READ-ONLY` at naka-block ang control actions)
4. **Panelist Q&A (10–15 mins):** Gamitin ang **Top 15 Q&A** sa `docs/DEFENSE_AND_DEMO_GUIDE.md`. Habang may comment ang panel, isulat agad sa **Panelist Revision Sheet**.
5. **Deliberation & Verdict:** Lalabas sandali ang group habang nagde-deliberate ang panel, tapos babalik para sa resulta (`Passed` / `Passed with Minor Revisions`) at pipirmahan ang **Approval & Revision Sheets**.

---

## Stage 5: Post-Defense Revisions, Hardbound & Handoff
1. Ayusin ang lahat ng hiniling sa **Panelist Revision Sheet** at i-update ang manuscript sa `CAPSTONE_MANUSCRIPT_PRINT.html`.
2. Magpa-pirma sa **Approval Sheet** (Adviser, Panelists, Dean/Chair).
3. Ipa-print at ipa-hardbound ang final PDF (`Print -> Save as PDF` mula sa `CAPSTONE_MANUSCRIPT_PRINT.html`).
4. Kung ibebenta o ipapasa sa ibang kaklase/kliyente, sundin ang reset checklist sa `docs/HANDOFF_AND_DEPLOYMENT_GUIDE.md` (burahin ang local `apps/api/data/pgdata` at i-generate ang sariling `.env` secrets).
