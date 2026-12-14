const API_URL = "https://ucms-portal.onrender.com/api";
let currentUser = JSON.parse(localStorage.getItem("ucms_user")) || null;

// Current page — set via <body data-page="..."> in each HTML file
const PAGE = document.body.dataset.page || "auth";
const EXEC_PAGES = ["club-details", "approvals", "users"];

function isExecutive() {
  return currentUser && currentUser.role === "executive";
}

// ================= JWT: attach token to every API call =================
// Wraps window.fetch so all existing fetch() calls automatically send
// `Authorization: Bearer <token>`; a 401 (expired/invalid session) kicks the
// user back to the login page.
const _origFetch = window.fetch.bind(window);
window.fetch = async (input, init = {}) => {
  const token = localStorage.getItem("ucms_token");
  if (token) init.headers = { ...(init.headers || {}), Authorization: `Bearer ${token}` };
  const res = await _origFetch(input, init);
  const url = typeof input === "string" ? input : input.url;
  if (res.status === 401 && !url.includes("/auth/")) {
    localStorage.removeItem("ucms_user");
    localStorage.removeItem("ucms_token");
    if (PAGE !== "auth") location.replace("index.html");
  }
  return res;
};

// ================= Toast system (replaces all alert()) =================
const TOAST_ICONS = {
  success: "ph-check-circle",
  error: "ph-x-circle",
  info: "ph-info",
  warning: "ph-warning-circle"
};
const TOAST_STYLES = {
  success: "border-emerald-500 bg-emerald-50 text-emerald-800",
  error: "border-rose-500 bg-rose-50 text-rose-800",
  info: "border-indigo-500 bg-indigo-50 text-indigo-800",
  warning: "border-amber-500 bg-amber-50 text-amber-800"
};

function showToast(message, type = "info") {
  let box = document.getElementById("toast-box");
  if (!box) {
    const style = document.createElement("style");
    style.textContent = `
      @keyframes ucms-toast-shrink { from { width: 100%; } to { width: 0%; } }
      .ucms-toast { animation: ucms-toast-in .25s ease-out; }
      @keyframes ucms-toast-in { from { opacity: 0; transform: translateY(-8px); } to { opacity: 1; transform: none; } }
    `;
    document.head.appendChild(style);
    box = document.createElement("div");
    box.id = "toast-box";
    box.className = "fixed top-4 left-1/2 -translate-x-1/2 md:left-auto md:right-4 md:translate-x-0 z-[60] flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm";
    document.body.appendChild(box);
  }
  const toast = document.createElement("div");
  toast.className = `ucms-toast relative overflow-hidden flex items-start gap-2 border-l-4 p-3 pr-8 rounded-lg shadow-lg cursor-pointer ${TOAST_STYLES[type] || TOAST_STYLES.info}`;
  toast.innerHTML = `
    <i class="ph ${TOAST_ICONS[type] || TOAST_ICONS.info} text-xl shrink-0 mt-0.5"></i>
    <span class="text-sm font-medium flex-1">${message}</span>
    <span class="absolute top-2 right-2 opacity-60 hover:opacity-100"><i class="ph ph-x"></i></span>
    <span class="absolute bottom-0 left-0 h-1 bg-current opacity-25" style="animation: ucms-toast-shrink 4s linear forwards;"></span>`;
  const dismiss = () => {
    toast.style.transition = "opacity .3s";
    toast.style.opacity = "0";
    setTimeout(() => toast.remove(), 300);
  };
  toast.onclick = dismiss;
  box.appendChild(toast);
  setTimeout(dismiss, 4000);
}

// ================= Custom confirm (replaces all confirm()) =================
function showConfirm(message, title = "Are you sure?") {
  return new Promise(resolve => {
    const overlay = document.createElement("div");
    overlay.className = "fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4";
    overlay.innerHTML = `
      <div class="bg-white rounded-xl shadow-xl w-full max-w-sm p-5 space-y-4">
        <h3 class="font-bold text-slate-800 flex items-center gap-2">
          <i class="ph ph-warning-circle text-amber-500 text-xl"></i> ${title}
        </h3>
        <p class="text-sm text-slate-600">${message}</p>
        <div class="flex justify-end gap-2">
          <button data-act="no" class="bg-slate-200 hover:bg-slate-300 text-slate-700 px-4 py-2 rounded text-sm font-semibold">Cancel</button>
          <button data-act="yes" class="bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 rounded text-sm font-semibold">Confirm</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    const close = val => { overlay.remove(); resolve(val); };
    overlay.querySelector('[data-act="no"]').onclick = () => close(false);
    overlay.querySelector('[data-act="yes"]').onclick = () => close(true);
    overlay.onclick = e => { if (e.target === overlay) close(false); };
  });
}

// ================= Auth guard (multipage redirects) =================
if (PAGE !== "auth" && !currentUser) {
  location.replace("index.html");
} else if (PAGE === "auth" && currentUser) {
  location.replace("clubs.html");
} else if (PAGE !== "auth" && EXEC_PAGES.includes(PAGE) && !isExecutive()) {
  location.replace("clubs.html");
}

// ================= Shell (navbar/sidebar on every logged-in page) =================
if (currentUser && PAGE !== "auth") {
  const nameEl = document.getElementById("nav-user-name");
  if (nameEl) nameEl.innerText = `${currentUser.full_name} (${currentUser.student_id})`;
  // Executive-only elements: sidebar group + post forms
  document.querySelectorAll("[data-exec-only]").forEach(el =>
    el.classList.toggle("hidden", !isExecutive())
  );
}

// Hamburger toggles the sidebar (mobile only)
function toggleNav() {
  const sidebar = document.getElementById("sidebar");
  if (!sidebar) return;
  const hidden = sidebar.classList.toggle("hidden");
  const icon = document.querySelector("#nav-toggle i");
  if (icon) icon.className = hidden ? "ph ph-list text-2xl" : "ph ph-x text-2xl";
}

function logout() {
  localStorage.removeItem("ucms_user");
  localStorage.removeItem("ucms_token");
  location.href = "index.html";
}

function downloadPDF() {
  const token = localStorage.getItem("ucms_token") || "";
  window.open(`${API_URL}/events/portfolio/${currentUser.id}?token=${token}`, "_blank");
}

// ================= Auth (index.html) =================
function togglePassword(inputId, btn) {
  const input = document.getElementById(inputId);
  const showing = input.type === "text";
  input.type = showing ? "password" : "text";
  const icon = btn.querySelector("i");
  icon.className = showing ? "ph ph-eye text-lg" : "ph ph-eye-slash text-lg";
  btn.title = showing ? "Show password" : "Hide password";
  btn.setAttribute("aria-label", btn.title);
}

function showRegister() {
  document.getElementById("login-card").classList.add("hidden");
  document.getElementById("register-card").classList.remove("hidden");
}

function showLogin() {
  document.getElementById("register-card").classList.add("hidden");
  document.getElementById("login-card").classList.remove("hidden");
}

function navShowLogin() {
  showLogin();
  document.getElementById("auth-section").scrollIntoView({ behavior: "smooth" });
}

function navShowRegister() {
  showRegister();
  document.getElementById("auth-section").scrollIntoView({ behavior: "smooth" });
}

const registerForm = document.getElementById("register-form");
if (registerForm) registerForm.onsubmit = async (e) => {
  e.preventDefault();
  const body = {
    student_id: document.getElementById("reg-id").value,
    full_name: document.getElementById("reg-name").value,
    email: document.getElementById("reg-email").value,
    department: document.getElementById("reg-dept").value,
    password: document.getElementById("reg-pass").value
  };
  const res = await fetch(`${API_URL}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  showToast(data.message || data.error, res.ok ? "success" : "error");
  if (res.ok) {
    e.target.reset();
    showLogin(); // back to login view after successful registration
  }
};

const loginForm = document.getElementById("login-form");
if (loginForm) loginForm.onsubmit = async (e) => {
  e.preventDefault();
  const body = {
    email: document.getElementById("login-email").value,
    password: document.getElementById("login-password").value
  };
  const res = await fetch(`${API_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (res.ok) {
    currentUser = data.user;
    localStorage.setItem("ucms_user", JSON.stringify(currentUser));
    localStorage.setItem("ucms_token", data.token);
    showToast(`Welcome back, ${data.user.full_name}!`, "success");
    setTimeout(() => (location.href = "clubs.html"), 400);
  } else {
    showToast(data.error, "error");
  }
};

// ================= Clubs page =================
async function loadClubs() {
  const [clubsRes, myMemRes] = await Promise.all([
    fetch(`${API_URL}/clubs`),
    fetch(`${API_URL}/clubs/memberships?user_id=${currentUser.id}`)
  ]);
  const clubs = await clubsRes.json();
  const myMems = await myMemRes.json();
  const myDept = String(currentUser.department || "").toUpperCase();

  document.getElementById("clubs-grid").innerHTML = clubs.map(c => {
    const mem = myMems.find(m => m.club_id._id === c._id);
    const depts = c.departments || [];
    const open = depts.length === 0;
    const allowed = open || depts.some(d => String(d).toUpperCase() === myDept);

    let btn;
    if (mem) {
      btn = `<span class="inline-block mt-3 px-3 py-1 text-xs font-bold rounded bg-amber-100 text-amber-800"><i class="ph ph-clock"></i> Status: ${mem.status}</span>`;
    } else if (allowed) {
      btn = `<button onclick="applyClub('${c._id}')" class="mt-3 bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded text-sm flex items-center gap-1.5"><i class="ph ph-plus-circle"></i> Apply to Join</button>`;
    } else {
      btn = `<span class="inline-block mt-3 px-3 py-1 text-xs font-bold rounded bg-amber-100 text-amber-800"><i class="ph ph-lock-key"></i> ${depts.join(", ")} students only</span>`;
    }
    const deptTag = open
      ? `<span class="text-xs font-semibold text-emerald-700 flex items-center gap-1"><i class="ph ph-globe"></i> Open to all departments</span>`
      : `<span class="text-xs font-semibold text-amber-700 flex items-center gap-1"><i class="ph ph-users-three"></i> ${depts.join(", ")}</span>`;

    return `
      <div class="border p-4 rounded-lg bg-slate-50">
        <span class="text-xs font-semibold text-indigo-600 flex items-center gap-1"><i class="ph ph-tag"></i> ${c.category}</span>
        <h3 class="font-bold text-base">${c.club_name}</h3>
        <p class="text-xs text-slate-600 mt-1">${c.description}</p>
        <div class="mt-2">${deptTag}</div>
        ${btn}
      </div>`;
  }).join("");
}

async function applyClub(club_id) {
  const res = await fetch(`${API_URL}/clubs/apply`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: currentUser.id, club_id })
  });
  const data = await res.json();
  showToast(data.message || data.error, res.ok ? "success" : "error");
  loadClubs();
}

// ================= Notices page =================
async function populateClubDropdown(selectId) {
  const res = await fetch(`${API_URL}/clubs`);
  const clubs = await res.json();
  const el = document.getElementById(selectId);
  if (el) el.innerHTML = clubs.map(c => `<option value="${c._id}">${c.club_name}</option>`).join("");
}

async function loadNotices() {
  const res = await fetch(`${API_URL}/clubs/notices?user_id=${currentUser.id}`);
  const notices = await res.json();
  const exec = isExecutive();
  document.getElementById("notices-list").innerHTML = notices.length === 0
    ? `<p class="text-sm text-slate-500 flex items-center gap-2"><i class="ph ph-megaphone"></i> No notices available yet.</p>`
    : notices.map(n => `
      <div data-notice-id="${n._id}" class="border-l-4 ${n.is_member_only ? 'border-amber-500 bg-amber-50' : 'border-indigo-500 bg-slate-50'} p-3 rounded">
        <div class="flex justify-between text-xs font-semibold">
          <span class="flex items-center gap-1"><i class="ph ph-buildings"></i> ${n.club_id.club_name}</span>
          <span class="flex items-center gap-1"><i class="ph ${n.is_member_only ? 'ph-lock-key' : 'ph-globe'}"></i> ${n.is_member_only ? 'MEMBER-ONLY' : 'PUBLIC'}</span>
        </div>
        <h4 class="font-bold text-sm mt-1">${n.title}</h4>
        <p class="text-sm text-slate-700">${n.content}</p>
        ${exec ? `
        <div class="flex gap-2 mt-2 justify-end">
          <button onclick="editNotice('${n._id}')" class="bg-indigo-500 hover:bg-indigo-600 text-white px-2.5 py-1 rounded text-xs flex items-center gap-1"><i class="ph ph-pencil-simple"></i> Edit</button>
          <button onclick="deleteNotice('${n._id}')" class="bg-rose-500 hover:bg-rose-600 text-white px-2.5 py-1 rounded text-xs flex items-center gap-1"><i class="ph ph-trash"></i> Delete</button>
        </div>` : ''}
      </div>`).join("");
}

// Executive: swap the notice card for an inline edit form
function editNotice(id) {
  const card = document.querySelector(`[data-notice-id="${id}"]`);
  if (!card) return;
  const title = card.querySelector("h4").innerText;
  const content = card.querySelector("p").innerText;
  const memberOnly = card.querySelector("span i.ph-lock-key") !== null;
  const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  card.innerHTML = `
    <form onsubmit="saveNotice(event, '${id}')" class="space-y-2">
      <input type="text" id="edit-title" value="${esc(title)}" placeholder="Notice Title (min 5 chars)" required minlength="5" maxlength="100" class="w-full border p-2 rounded text-sm" />
      <textarea id="edit-content" placeholder="Notice Details (min 10 chars)" required minlength="10" maxlength="2000" rows="3" class="w-full border p-2 rounded text-sm">${esc(content)}</textarea>
      <label class="flex items-center gap-2 text-xs font-semibold">
        <input type="checkbox" id="edit-member-only" ${memberOnly ? "checked" : ""} /> Member-Only Notice
      </label>
      <div class="flex gap-2 justify-end">
        <button type="button" onclick="loadNotices()" class="bg-slate-400 hover:bg-slate-500 text-white px-3 py-1 rounded text-xs flex items-center gap-1"><i class="ph ph-x"></i> Cancel</button>
        <button type="submit" class="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1 rounded text-xs flex items-center gap-1"><i class="ph ph-floppy-disk"></i> Save</button>
      </div>
    </form>`;
}

async function saveNotice(e, id) {
  e.preventDefault();
  const form = e.target; // scope to this card's form (ids may repeat across cards)
  const res = await fetch(`${API_URL}/clubs/notices/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      user_id: currentUser.id,
      title: form.querySelector("#edit-title").value,
      content: form.querySelector("#edit-content").value,
      is_member_only: form.querySelector("#edit-member-only").checked
    })
  });
  const data = await res.json();
  if (res.ok) {
    showToast("Notice updated.", "success");
    loadNotices();
  } else {
    showToast(data.error, "error");
  }
}

async function deleteNotice(id) {
  if (!(await showConfirm("Delete this notice? This cannot be undone.", "Delete notice?"))) return;
  const res = await fetch(`${API_URL}/clubs/notices/${id}`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: currentUser.id })
  });
  const data = await res.json();
  if (res.ok) {
    showToast("Notice deleted.", "success");
    loadNotices();
  } else {
    showToast(data.error, "error");
  }
}

const noticeForm = document.getElementById("notice-form");
if (noticeForm) noticeForm.onsubmit = async (e) => {
  e.preventDefault();
  const body = {
    club_id: document.getElementById("notice-club").value,
    title: document.getElementById("notice-title").value,
    content: document.getElementById("notice-content").value,
    is_member_only: document.getElementById("notice-member-only").checked,
    posted_by: currentUser.id
  };
  const res = await fetch(`${API_URL}/clubs/notices`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (res.ok) {
    e.target.reset();
    showToast("Notice published.", "success");
    loadNotices();
  } else {
    showToast(data.error, "error");
  }
};

// ================= Events page =================
async function loadEvents() {
  const res = await fetch(`${API_URL}/events`);
  const events = await res.json();
  document.getElementById("events-list").innerHTML = events.length === 0
    ? `<p class="text-sm text-slate-500 flex items-center gap-2"><i class="ph ph-calendar"></i> No upcoming events.</p>`
    : events.map(ev => {
      const myRec = ev.registration_records.find(r => r.user_id === currentUser.id);
      return `
        <div class="border p-4 rounded-lg">
          <div class="flex flex-wrap justify-between items-center gap-3">
            <div>
              <span class="text-xs font-bold text-indigo-600 flex items-center gap-1"><i class="ph ph-buildings"></i> ${ev.club_id.club_name}</span>
              <h4 class="font-bold flex items-center gap-2"><i class="ph ph-ticket"></i> ${ev.title}</h4>
              <p class="text-xs text-slate-600"><i class="ph ph-clock"></i> ${new Date(ev.date_time).toLocaleString()} • <i class="ph ph-map-pin"></i> Venue: ${ev.venue} • Registered: ${ev.registration_records.length}/${ev.capacity}</p>
            </div>
            <div class="space-x-2">
              ${!myRec
                ? `<button onclick="rsvpEvent('${ev._id}')" class="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded text-xs flex items-center gap-1.5 inline-flex"><i class="ph ph-ticket"></i> Register / RSVP</button>`
                : `<span class="text-xs font-semibold text-emerald-700 flex items-center gap-1 inline-flex"><i class="ph ${myRec.attended_status ? 'ph-check-circle' : 'ph-clock'}"></i> Registered (${myRec.attended_status ? 'Attended' : 'Pending Check-in'})</span>`
              }
              ${isExecutive()
                ? `<button onclick="toggleAttPanel('${ev._id}')" class="bg-slate-700 hover:bg-slate-800 text-white px-3 py-1.5 rounded text-xs flex items-center gap-1.5 inline-flex"><i class="ph ph-list-checks"></i> Mark Attendance</button>`
                : ''}
            </div>
          </div>
          <div id="att-panel-${ev._id}" class="hidden mt-3 border-t pt-3 space-y-2"></div>
        </div>`;
    }).join("");
}

const eventForm = document.getElementById("event-form");
if (eventForm) eventForm.onsubmit = async (e) => {
  e.preventDefault();
  const body = {
    club_id: document.getElementById("event-club").value,
    title: document.getElementById("event-title").value,
    date_time: document.getElementById("event-date").value.replace(" ", "T"),
    venue: document.getElementById("event-venue").value,
    capacity: Number(document.getElementById("event-capacity").value),
    user_id: currentUser.id
  };
  const res = await fetch(`${API_URL}/events`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (res.ok) {
    e.target.reset();
    showToast("Event created.", "success");
    loadEvents();
  } else {
    showToast(data.error, "error");
  }
};

async function rsvpEvent(id) {
  const res = await fetch(`${API_URL}/events/${id}/rsvp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: currentUser.id })
  });
  const data = await res.json();
  showToast(data.message || data.error, res.ok ? "success" : "error");
  loadEvents();
}

// Executive attendance panel: list registrants and mark/unmark any of them
async function toggleAttPanel(eventId) {
  const panel = document.getElementById(`att-panel-${eventId}`);
  if (!panel) return;
  if (!panel.classList.contains("hidden")) {
    panel.classList.add("hidden");
    return;
  }
  panel.classList.remove("hidden");
  if (panel.dataset.loaded !== "1") await loadAttPanel(eventId);
}

async function loadAttPanel(eventId) {
  const panel = document.getElementById(`att-panel-${eventId}`);
  if (!panel) return;
  const res = await fetch(`${API_URL}/events/${eventId}/registrants?user_id=${currentUser.id}`);
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    showToast(data.error || "Failed to load registrants.", "error");
    return;
  }
  const regs = await res.json();
  panel.dataset.loaded = "1";
  panel.innerHTML = `
    <p class="text-xs font-bold uppercase tracking-wide text-slate-400 flex items-center gap-1"><i class="ph ph-list-checks"></i> Attendance List (${regs.length} registered)</p>
    ${regs.length === 0
      ? `<p class="text-sm text-slate-500">No registrations yet.</p>`
      : regs.map(r => `
      <div class="flex flex-wrap justify-between items-center gap-2 border p-2 rounded bg-slate-50">
        <span class="text-sm flex items-center gap-2"><i class="ph ph-student"></i> <strong>${r.full_name}</strong> <span class="text-xs text-slate-500">${r.student_id} • ${r.department}</span></span>
        <div class="flex items-center gap-2">
          <span class="text-xs font-bold px-2 py-0.5 rounded ${r.attended_status ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}"><i class="ph ${r.attended_status ? 'ph-check-circle' : 'ph-clock'}"></i> ${r.attended_status ? 'Attended' : 'Not marked'}</span>
          <button onclick="setAttendance('${eventId}', '${r.user_id}', ${!r.attended_status})" class="${r.attended_status ? 'bg-slate-400 hover:bg-slate-500' : 'bg-emerald-600 hover:bg-emerald-700'} text-white px-2.5 py-1 rounded text-xs flex items-center gap-1"><i class="ph ${r.attended_status ? 'ph-arrow-counter-clockwise' : 'ph-check'}"></i> ${r.attended_status ? 'Undo' : 'Mark'}</button>
        </div>
      </div>`).join("")}`;
}

async function setAttendance(eventId, targetUserId, attended) {
  const res = await fetch(`${API_URL}/events/${eventId}/attendance`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      user_id: currentUser.id,
      target_user_id: targetUserId,
      attended_status: attended,
      role: attended ? "Active Participant" : "Attendee"
    })
  });
  const data = await res.json();
  if (res.ok) {
    showToast(attended ? "Attendance marked." : "Attendance undone.", "success");
    const panel = document.getElementById(`att-panel-${eventId}`);
    if (panel) panel.dataset.loaded = "";
    await loadAttPanel(eventId);
  } else {
    showToast(data.error, "error");
  }
}

// ================= Executive: Club Details (add & edit) =================
let allClubs = [];
let editingClubId = null;

async function loadClubManage() {
  const res = await fetch(`${API_URL}/clubs`);
  allClubs = await res.json();
  document.getElementById("club-manage-list").innerHTML = allClubs.map(c => {
    const depts = (c.departments || []).join(", ") || "All departments";
    return `
    <div class="flex justify-between items-center gap-3 border p-3 rounded">
      <div class="min-w-0">
        <p class="font-bold text-sm flex items-center gap-1.5"><i class="ph ph-buildings"></i> ${c.club_name} <span class="text-xs font-semibold text-indigo-600">(${c.category})</span></p>
        <p class="text-xs text-slate-600 truncate">${c.description}</p>
        <p class="text-xs font-semibold text-amber-700 flex items-center gap-1"><i class="ph ph-users-three"></i> ${depts}</p>
      </div>
      <button onclick="fillClubForm('${c._id}')" class="shrink-0 bg-indigo-500 hover:bg-indigo-600 text-white px-3 py-1 rounded text-xs flex items-center gap-1"><i class="ph ph-pencil-simple"></i> Edit</button>
    </div>`;
  }).join("");
}

function fillClubForm(id) {
  const c = allClubs.find(x => x._id === id);
  if (!c) return;
  editingClubId = id;
  document.getElementById("club-name").value = c.club_name;
  document.getElementById("club-category").value = c.category;
  document.getElementById("club-desc").value = c.description;
  document.getElementById("club-depts").value = (c.departments || []).join(", ");
  document.getElementById("club-submit").innerHTML = '<i class="ph ph-floppy-disk"></i> Save Changes';
  document.getElementById("club-cancel").classList.remove("hidden");
  document.getElementById("club-form").scrollIntoView({ behavior: "smooth", block: "center" });
}

function resetClubForm() {
  editingClubId = null;
  document.getElementById("club-form").reset();
  document.getElementById("club-submit").innerHTML = '<i class="ph ph-plus-circle"></i> Add Club';
  document.getElementById("club-cancel").classList.add("hidden");
}

const clubForm = document.getElementById("club-form");
if (clubForm) clubForm.onsubmit = async (e) => {
  e.preventDefault();
  const body = {
    user_id: currentUser.id,
    club_name: document.getElementById("club-name").value,
    category: document.getElementById("club-category").value,
    description: document.getElementById("club-desc").value,
    departments: document.getElementById("club-depts").value
      .split(",").map(s => s.trim()).filter(Boolean)
  };
  const res = await fetch(editingClubId ? `${API_URL}/clubs/${editingClubId}` : `${API_URL}/clubs`, {
    method: editingClubId ? "PATCH" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (res.ok) {
    showToast(editingClubId ? "Club updated." : "Club created.", "success");
    resetClubForm();
    loadClubManage();
  } else {
    showToast(data.error, "error");
  }
};

// ================= Executive: Membership Approvals =================
async function loadPendingApps() {
  const res = await fetch(`${API_URL}/clubs/memberships`);
  const mems = await res.json();
  const pending = mems.filter(m => m.status === "PENDING");
  document.getElementById("pending-apps").innerHTML = pending.length === 0
    ? `<p class="text-sm text-slate-500 flex items-center gap-2"><i class="ph ph-check-circle"></i> No pending applications.</p>`
    : pending.map(m => `
      <div class="flex justify-between items-center border p-3 rounded gap-3">
        <span class="text-sm flex items-center gap-2"><i class="ph ph-student"></i> <strong>${m.user_id.full_name}</strong> (${m.user_id.student_id}) applied to <strong>${m.club_id.club_name}</strong></span>
        <div class="space-x-2">
          <button onclick="decideApp('${m._id}', 'APPROVED')" class="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1 rounded text-xs flex items-center gap-1 inline-flex"><i class="ph ph-check-circle"></i> Approve</button>
          <button onclick="decideApp('${m._id}', 'REJECTED')" class="bg-rose-600 hover:bg-rose-700 text-white px-3 py-1 rounded text-xs flex items-center gap-1 inline-flex"><i class="ph ph-x-circle"></i> Reject</button>
        </div>
      </div>`).join("");
}

async function decideApp(id, status) {
  const res = await fetch(`${API_URL}/clubs/memberships/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status })
  });
  const data = await res.json().catch(() => ({}));
  showToast(res.ok ? `Application ${status.toLowerCase()}.` : (data.error || "Update failed."), res.ok ? "success" : "error");
  loadPendingApps();
}

// ================= Executive: User Manager =================
let allUsers = [];

async function loadUsers() {
  const res = await fetch(`${API_URL}/users?user_id=${currentUser.id}`);
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    showToast(data.error || "Failed to load users.", "error");
    return;
  }
  allUsers = await res.json();
  renderUsers();
}

function filterUsers() {
  renderUsers(document.getElementById("user-search").value);
}

function renderUsers(filter = "") {
  const f = filter.toLowerCase();
  const list = allUsers.filter(u =>
    !f ||
    u.full_name.toLowerCase().includes(f) ||
    u.student_id.toLowerCase().includes(f) ||
    u.email.toLowerCase().includes(f)
  );
  document.getElementById("users-list").innerHTML = list.length === 0
    ? `<p class="text-sm text-slate-500 flex items-center gap-2"><i class="ph ph-student"></i> No users match.</p>`
    : list.map(u => {
      const isSelf = u._id === currentUser.id;
      const exec = u.role === "executive";
      return `
        <div class="flex flex-wrap justify-between items-center gap-3 border p-3 rounded">
          <div class="min-w-0">
            <p class="font-bold text-sm flex items-center gap-1.5"><i class="ph ph-student"></i> ${u.full_name} ${isSelf ? '<span class="text-xs font-normal text-slate-400">(you)</span>' : ''}</p>
            <p class="text-xs text-slate-600">${u.student_id} • ${u.email} • ${u.department}</p>
          </div>
          <div class="flex items-center gap-2">
            <span class="px-2 py-0.5 text-[11px] font-bold rounded ${exec ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-200 text-slate-600'}">${exec ? 'EXECUTIVE' : 'STUDENT'}</span>
            ${!isSelf ? `
              <button onclick="toggleUserRole('${u._id}', '${u.role}')" class="${exec ? 'bg-amber-500 hover:bg-amber-600' : 'bg-emerald-600 hover:bg-emerald-700'} text-white px-3 py-1 rounded text-xs flex items-center gap-1"><i class="ph ${exec ? 'ph-arrow-down' : 'ph-shield-check'}"></i> ${exec ? 'Demote' : 'Promote'}</button>
              <button onclick="deleteUser('${u._id}')" class="bg-rose-500 hover:bg-rose-600 text-white px-3 py-1 rounded text-xs flex items-center gap-1"><i class="ph ph-trash"></i> Delete</button>` : ''}
          </div>
        </div>`;
    }).join("");
}

async function toggleUserRole(id, role) {
  const next = role === "executive" ? "student" : "executive";
  if (!(await showConfirm(`Change this user to ${next}?`, "Change role?"))) return;
  const res = await fetch(`${API_URL}/users/${id}/role`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: currentUser.id, role: next })
  });
  const data = await res.json();
  if (res.ok) {
    showToast(`User is now ${next}.`, "success");
    loadUsers();
  } else {
    showToast(data.error, "error");
  }
}

async function deleteUser(id) {
  if (!(await showConfirm("Delete this user? Their memberships and posted notices will be removed too.", "Delete user?"))) return;
  const res = await fetch(`${API_URL}/users/${id}`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: currentUser.id })
  });
  const data = await res.json();
  if (res.ok) {
    showToast(data.message, "success");
    loadUsers();
  } else {
    showToast(data.error, "error");
  }
}

// ================= Attendance (student view + executive tracker) =================
const attCharts = {};
const attChartColors = {
  indigo: "#4f46e5",
  indigoLight: "#a5b4fc",
  emerald: "#10b981",
  amber: "#f59e0b",
  rose: "#f43f5e"
};

function makeChart(canvasId, config) {
  const el = document.getElementById(canvasId);
  if (!el || !window.Chart) return;
  if (attCharts[canvasId]) attCharts[canvasId].destroy();
  attCharts[canvasId] = new Chart(el, config);
}

function attCard(label, value, icon, color) {
  return `
    <div class="border rounded-lg p-3 bg-slate-50">
      <p class="text-xs font-semibold text-slate-500 flex items-center gap-1"><i class="ph ${icon} ${color}"></i> ${label}</p>
      <p class="text-xl font-bold ${color}">${value}</p>
    </div>`;
}

async function loadAttendance() {
  const execPanel = document.getElementById("exec-att-panel");
  const studentPanel = document.getElementById("student-att-panel");
  execPanel.classList.toggle("hidden", !isExecutive());
  studentPanel.classList.toggle("hidden", isExecutive());
  if (isExecutive()) await loadExecAttendance();
  else await loadMyAttendance();
}

// ---- Executive: club + member tracker ----
let allAttMembers = [];

async function loadExecAttendance() {
  const res = await fetch(`${API_URL}/events/attendance/overview?user_id=${currentUser.id}`);
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    showToast(data.error || "Failed to load attendance data.", "error");
    return;
  }
  const data = await res.json();
  const t = data.totals;

  document.getElementById("att-stat-cards").innerHTML =
    attCard("Events Held", t.events, "ph-calendar-check", "text-indigo-600") +
    attCard("Total Registrations", t.registered, "ph-ticket", "text-slate-600") +
    attCard("Attended", t.attended, "ph-check-circle", "text-emerald-600") +
    attCard("Overall Rate", t.rate + "%", "ph-chart-bar", "text-amber-600");

  // Club-wise grouped bars
  makeChart("club-chart", {
    type: "bar",
    data: {
      labels: data.clubs.map(c => c.club_name),
      datasets: [
        { label: "Registered", data: data.clubs.map(c => c.registered), backgroundColor: attChartColors.indigoLight, borderRadius: 6 },
        { label: "Attended", data: data.clubs.map(c => c.attended), backgroundColor: attChartColors.indigo, borderRadius: 6 }
      ]
    },
    options: {
      responsive: true,
      plugins: { legend: { labels: { font: { size: 11 } } } },
      scales: { y: { beginAtZero: true, ticks: { precision: 0 } }, x: { ticks: { font: { size: 10 } } } }
    }
  });

  // Monthly line
  const monthLabels = data.timeline.map(m => m.month);
  makeChart("month-chart", {
    type: "line",
    data: {
      labels: monthLabels,
      datasets: [
        { label: "Registered", data: data.timeline.map(m => m.registered), borderColor: attChartColors.indigoLight, backgroundColor: "rgba(165,180,252,.25)", fill: true, tension: 0.35, pointRadius: 4 },
        { label: "Attended", data: data.timeline.map(m => m.attended), borderColor: attChartColors.emerald, backgroundColor: "rgba(16,185,129,.2)", fill: true, tension: 0.35, pointRadius: 4 }
      ]
    },
    options: {
      responsive: true,
      plugins: { legend: { labels: { font: { size: 11 } } } },
      scales: { y: { beginAtZero: true, ticks: { precision: 0 } }, x: { ticks: { font: { size: 10 } } } }
    }
  });

  allAttMembers = data.members;
  renderAttMembers();
}

function filterAttMembers() {
  renderAttMembers(document.getElementById("att-member-search").value);
}

function renderAttMembers(filter = "") {
  const f = filter.toLowerCase();
  const list = allAttMembers.filter(m =>
    !f ||
    m.full_name.toLowerCase().includes(f) ||
    m.student_id.toLowerCase().includes(f) ||
    m.department.toLowerCase().includes(f)
  );
  document.getElementById("att-members-list").innerHTML = list.length === 0
    ? `<p class="text-sm text-slate-500 flex items-center gap-2"><i class="ph ph-student"></i> No members found.</p>`
    : list.map(m => `
      <div class="border p-3 rounded flex flex-wrap justify-between items-center gap-3">
        <div class="min-w-0">
          <p class="font-bold text-sm flex items-center gap-1.5"><i class="ph ph-student"></i> ${m.full_name}
            <span class="text-xs font-normal text-slate-500">${m.student_id} • ${m.department}</span>
          </p>
          <div class="flex items-center gap-2 mt-1.5">
            <div class="flex-1 max-w-40 bg-slate-200 rounded-full overflow-hidden">
              <div class="att-rate-bar" style="width: ${m.rate}%"></div>
            </div>
            <span class="text-xs font-bold ${m.rate >= 75 ? 'text-emerald-600' : m.rate >= 40 ? 'text-amber-600' : 'text-rose-600'}">${m.rate}%</span>
          </div>
        </div>
        <span class="text-xs font-semibold text-slate-600 whitespace-nowrap">
          <i class="ph ph-check-circle text-emerald-600"></i> ${m.attended} / ${m.registered} attended
        </span>
      </div>`).join("");
}

// ---- Student: my own attendance ----
async function loadMyAttendance() {
  const res = await fetch(`${API_URL}/events/attendance/mine/${currentUser.id}`);
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    showToast(data.error || "Failed to load your attendance.", "error");
    return;
  }
  const data = await res.json();
  const t = data.totals;

  document.getElementById("my-att-cards").innerHTML =
    attCard("Registered", t.registered, "ph-ticket", "text-indigo-600") +
    attCard("Attended", t.attended, "ph-check-circle", "text-emerald-600") +
    attCard("Not Attended", t.missed, "ph-x-circle", "text-rose-600") +
    attCard("Attendance Rate", t.rate + "%", "ph-chart-bar", "text-amber-600");

  makeChart("my-pie-chart", {
    type: "doughnut",
    data: {
      labels: ["Attended", "Not Attended"],
      datasets: [{
        data: [t.attended, t.missed],
        backgroundColor: [attChartColors.emerald, attChartColors.rose],
        borderWidth: 0
      }]
    },
    options: {
      responsive: true,
      plugins: {
        legend: { position: "bottom", labels: { font: { size: 11 } } }
      }
    }
  });

  makeChart("my-club-chart", {
    type: "bar",
    data: {
      labels: data.clubs.map(c => c.club_name),
      datasets: [
        { label: "Attended", data: data.clubs.map(c => c.attended), backgroundColor: attChartColors.indigo, borderRadius: 6 },
        { label: "Registered", data: data.clubs.map(c => c.registered), backgroundColor: attChartColors.indigoLight, borderRadius: 6 }
      ]
    },
    options: {
      responsive: true,
      plugins: { legend: { labels: { font: { size: 11 } } } },
      scales: { y: { beginAtZero: true, ticks: { precision: 0 } }, x: { ticks: { font: { size: 10 } } } }
    }
  });

  document.getElementById("my-att-history").innerHTML = data.history.length === 0
    ? `<p class="text-sm text-slate-500 flex items-center gap-2"><i class="ph ph-calendar"></i> You haven't registered for any events yet.</p>`
    : data.history.map(h => `
      <div class="border p-3 rounded flex flex-wrap justify-between items-center gap-3">
        <div class="min-w-0">
          <p class="font-bold text-sm flex items-center gap-1.5"><i class="ph ph-calendar-check"></i> ${h.title}</p>
          <p class="text-xs text-slate-600"><i class="ph ph-buildings"></i> ${h.club_name} • <i class="ph ph-clock"></i> ${new Date(h.date_time).toLocaleString()} • <i class="ph ph-map-pin"></i> ${h.venue}</p>
        </div>
        <span class="text-xs font-bold px-2.5 py-1 rounded whitespace-nowrap ${h.attended ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}">
          <i class="ph ${h.attended ? 'ph-check-circle' : 'ph-clock'}"></i> ${h.attended ? 'Attended' : 'Not Attended'}
        </span>
      </div>`).join("");
}

// ================= Page init =================
if (currentUser && PAGE !== "auth") {
  if (PAGE === "clubs") loadClubs();
  if (PAGE === "notices") { populateClubDropdown("notice-club"); loadNotices(); }
  if (PAGE === "attendance") loadAttendance();
  if (PAGE === "events") {
    populateClubDropdown("event-club");
    loadEvents();
    // Custom themed date & time picker (flatpickr, vendored locally)
    if (window.flatpickr) {
      flatpickr("#event-date", {
        enableTime: true,
        dateFormat: "Y-m-d H:i",
        minDate: "today",
        time_24hr: true,
        minuteIncrement: 5,
        disableMobile: true // show the custom picker everywhere, incl. Android WebView
      });
    }
  }
  if (PAGE === "club-details") loadClubManage();
  if (PAGE === "approvals") loadPendingApps();
  if (PAGE === "users") loadUsers();
}
