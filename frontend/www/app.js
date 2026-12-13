const API_URL = "http://192.168.0.44:5000/api";
let currentUser = JSON.parse(localStorage.getItem("ucms_user")) || null;

// Initialize UI
window.onload = () => {
  if (currentUser) showDashboard();
};

// Show/hide password toggle (eye icon on/off next to password inputs)
function togglePassword(inputId, btn) {
  const input = document.getElementById(inputId);
  const showing = input.type === "text";
  input.type = showing ? "password" : "text";
  const icon = btn.querySelector("i");
  icon.className = showing ? "ph ph-eye text-lg" : "ph ph-eye-slash text-lg";
  btn.title = showing ? "Show password" : "Hide password";
  btn.setAttribute("aria-label", btn.title);
}

// Navbar menu (hamburger on mobile): guest -> auth links, logged in -> sidebar
function toggleNav() {
  const icon = document.querySelector("#nav-toggle i");
  if (currentUser) {
    document.getElementById("nav-menu").classList.add("hidden");
    const hidden = document.getElementById("sidebar").classList.toggle("hidden");
    icon.className = hidden ? "ph ph-list text-2xl" : "ph ph-x text-2xl";
  } else {
    const hidden = document.getElementById("nav-menu").classList.toggle("hidden");
    icon.className = hidden ? "ph ph-list text-2xl" : "ph ph-x text-2xl";
  }
}

function closeNav() {
  const menu = document.getElementById("nav-menu");
  if (!menu.classList.contains("hidden")) toggleNav();
}

// Sidebar navigation: show one dashboard panel at a time
const SECTION_IDS = {
  clubs: "clubs-section",
  notices: "notices-section",
  events: "events-section",
  exec: "exec-panel",
  clubman: "club-manage-section",
  users: "users-section"
};

function showSection(name) {
  for (const [key, id] of Object.entries(SECTION_IDS)) {
    document.getElementById(id).classList.toggle("hidden", key !== name);
    const btn = document.getElementById("side-" + key);
    if (btn) btn.classList.toggle("side-active", key === name);
  }
  // Close the sidebar after picking (mobile only — desktop keeps md:block)
  document.getElementById("sidebar").classList.add("hidden");
  const icon = document.querySelector("#nav-toggle i");
  if (icon) icon.className = "ph ph-list text-2xl";
}

// Navbar guest links switch the auth view and scroll to it
function navShowLogin() {
  showLogin();
  closeNav();
  document.getElementById("auth-section").scrollIntoView({ behavior: "smooth" });
}

function navShowRegister() {
  showRegister();
  closeNav();
  document.getElementById("auth-section").scrollIntoView({ behavior: "smooth" });
}

// Switch between Login and Register views (shown one at a time)
function showRegister() {
  document.getElementById("login-card").classList.add("hidden");
  document.getElementById("register-card").classList.remove("hidden");
}

function showLogin() {
  document.getElementById("register-card").classList.add("hidden");
  document.getElementById("login-card").classList.remove("hidden");
}

function isExecutive() {
  return currentUser && currentUser.role === "executive";
}

// Register
document.getElementById("register-form").onsubmit = async (e) => {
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
  alert(data.message || data.error);
  if (res.ok) {
    e.target.reset();
    showLogin(); // back to login view after successful registration
  }
};

// Login
document.getElementById("login-form").onsubmit = async (e) => {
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
    showDashboard();
  } else {
    alert(data.error);
  }
};

function logout() {
  localStorage.removeItem("ucms_user");
  location.reload();
}

async function showDashboard() {
  document.getElementById("auth-section").classList.add("hidden");
  document.getElementById("dashboard-section").classList.remove("hidden");
  document.getElementById("guest-nav").classList.add("hidden");
  document.getElementById("user-nav").classList.remove("hidden");
  document.getElementById("nav-menu").classList.add("hidden");
  document.getElementById("nav-user-name").innerText = `${currentUser.full_name} (${currentUser.student_id})`;

  // Executive-only: sidebar group (Club Details / Approval / User Manager) + forms
  document.getElementById("exec-nav-group").classList.toggle("hidden", !isExecutive());
  document.getElementById("notice-post-panel").classList.toggle("hidden", !isExecutive());
  document.getElementById("event-post-panel").classList.toggle("hidden", !isExecutive());

  showSection("clubs");

  const loads = [loadClubsAndMemberships(), loadNotices(), loadEvents()];
  if (isExecutive()) loads.push(loadClubManage(), loadUsers());
  await Promise.all(loads);
}

async function loadClubsAndMemberships() {
  const requests = [
    fetch(`${API_URL}/clubs`),
    fetch(`${API_URL}/clubs/memberships?user_id=${currentUser.id}`)
  ];
  // The full membership list (for approval review) is only fetched by executives
  if (isExecutive()) requests.push(fetch(`${API_URL}/clubs/memberships`));

  const [clubsRes, myMemRes, allMemRes] = await Promise.all(requests);
  const clubs = await clubsRes.json();
  const myMems = await myMemRes.json();
  const allMems = allMemRes ? await allMemRes.json() : [];

  // Populate club dropdowns for Executive forms
  const options = clubs.map(c => `<option value="${c._id}">${c.club_name}</option>`).join("");
  document.getElementById("notice-club").innerHTML = options;
  document.getElementById("event-club").innerHTML = options;

  // Render Clubs Grid
  document.getElementById("clubs-grid").innerHTML = clubs.map(c => {
    const mem = myMems.find(m => m.club_id._id === c._id);
    const btn = mem
      ? `<span class="inline-block mt-2 px-3 py-1 text-xs font-bold rounded bg-amber-100 text-amber-800"><i class="ph ph-clock"></i> Status: ${mem.status}</span>`
      : `<button onclick="applyClub('${c._id}')" class="mt-3 bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded text-sm flex items-center gap-1.5"><i class="ph ph-plus-circle"></i> Apply to Join</button>`;
    return `
      <div class="border p-4 rounded-lg bg-slate-50">
        <span class="text-xs font-semibold text-indigo-600 flex items-center gap-1"><i class="ph ph-tag"></i> ${c.category}</span>
        <h3 class="font-bold text-base">${c.club_name}</h3>
        <p class="text-xs text-slate-600 mt-1">${c.description}</p>
        ${btn}
      </div>`;
  }).join("");

  // Render Pending Applications for Executive Review (executives only)
  if (isExecutive()) {
    const pending = allMems.filter(m => m.status === "PENDING");
    document.getElementById("pending-apps").innerHTML = pending.length === 0
      ? `<p class="text-sm text-slate-500 flex items-center gap-2"><i class="ph ph-check-circle"></i> No pending applications.</p>`
      : pending.map(m => `
        <div class="flex justify-between items-center border p-3 rounded">
          <span class="text-sm flex items-center gap-2"><i class="ph ph-student"></i> <strong>${m.user_id.full_name}</strong> (${m.user_id.student_id}) applied to <strong>${m.club_id.club_name}</strong></span>
          <div class="space-x-2">
            <button onclick="decideApp('${m._id}', 'APPROVED')" class="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1 rounded text-xs flex items-center gap-1 inline-flex"><i class="ph ph-check-circle"></i> Approve</button>
            <button onclick="decideApp('${m._id}', 'REJECTED')" class="bg-rose-600 hover:bg-rose-700 text-white px-3 py-1 rounded text-xs flex items-center gap-1 inline-flex"><i class="ph ph-x-circle"></i> Reject</button>
          </div>
        </div>`).join("");
  }
}

async function applyClub(club_id) {
  const res = await fetch(`${API_URL}/clubs/apply`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: currentUser.id, club_id })
  });
  const data = await res.json();
  alert(data.message || data.error);
  loadClubsAndMemberships();
}

async function decideApp(id, status) {
  await fetch(`${API_URL}/clubs/memberships/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status })
  });
  loadClubsAndMemberships();
  loadNotices();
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
    loadNotices();
  } else {
    alert(data.error);
  }
}

async function deleteNotice(id) {
  if (!confirm("Delete this notice? This cannot be undone.")) return;
  const res = await fetch(`${API_URL}/clubs/notices/${id}`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: currentUser.id })
  });
  const data = await res.json();
  if (res.ok) {
    loadNotices();
  } else {
    alert(data.error);
  }
}

document.getElementById("notice-form").onsubmit = async (e) => {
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
  if (res.ok) {
    e.target.reset();
    loadNotices();
  }
};

async function loadEvents() {
  const res = await fetch(`${API_URL}/events`);
  const events = await res.json();
  document.getElementById("events-list").innerHTML = events.length === 0
    ? `<p class="text-sm text-slate-500 flex items-center gap-2"><i class="ph ph-calendar"></i> No upcoming events.</p>`
    : events.map(ev => {
      const myRec = ev.registration_records.find(r => r.user_id === currentUser.id);
      return `
        <div class="border p-4 rounded-lg flex flex-wrap justify-between items-center gap-3">
          <div>
            <span class="text-xs font-bold text-indigo-600 flex items-center gap-1"><i class="ph ph-buildings"></i> ${ev.club_id.club_name}</span>
            <h4 class="font-bold flex items-center gap-2"><i class="ph ph-ticket"></i> ${ev.title}</h4>
            <p class="text-xs text-slate-600"><i class="ph ph-clock"></i> ${new Date(ev.date_time).toLocaleString()} • <i class="ph ph-map-pin"></i> Venue: ${ev.venue} • Registered: ${ev.registration_records.length}/${ev.capacity}</p>
          </div>
          <div class="space-x-2">
            ${!myRec
              ? `<button onclick="rsvpEvent('${ev._id}')" class="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded text-xs flex items-center gap-1.5 inline-flex"><i class="ph ph-ticket"></i> Register / RSVP</button>`
              : `<span class="text-xs font-semibold text-emerald-700 flex items-center gap-1 inline-flex"><i class="ph ${myRec.attended_status ? 'ph-check-circle' : 'ph-clock'}"></i> Registered (${myRec.attended_status ? 'Attended' : 'Pending Check-in'})</span>
                 ${isExecutive() && !myRec.attended_status ? `<button onclick="markAttended('${ev._id}')" class="bg-slate-700 hover:bg-slate-800 text-white px-2.5 py-1 rounded text-xs flex items-center gap-1 inline-flex"><i class="ph ph-check"></i> Exec: Mark Attended</button>` : ''}`
            }
          </div>
        </div>`;
    }).join("");
}

document.getElementById("event-form").onsubmit = async (e) => {
  e.preventDefault();
  const body = {
    club_id: document.getElementById("event-club").value,
    title: document.getElementById("event-title").value,
    date_time: document.getElementById("event-date").value,
    venue: document.getElementById("event-venue").value,
    capacity: Number(document.getElementById("event-capacity").value),
    user_id: currentUser.id
  };
  const res = await fetch(`${API_URL}/events`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (res.ok) {
    e.target.reset();
    loadEvents();
  } else {
    const data = await res.json();
    alert(data.error);
  }
};

async function rsvpEvent(id) {
  const res = await fetch(`${API_URL}/events/${id}/rsvp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: currentUser.id })
  });
  const data = await res.json();
  alert(data.message || data.error);
  loadEvents();
}

async function markAttended(id) {
  await fetch(`${API_URL}/events/${id}/attendance`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: currentUser.id, attended_status: true, role: "Active Participant" })
  });
  loadEvents();
}

// ================= Executive: Club Details (add & edit) =================
let allClubs = [];
let editingClubId = null;

async function loadClubManage() {
  const res = await fetch(`${API_URL}/clubs`);
  allClubs = await res.json();
  document.getElementById("club-manage-list").innerHTML = allClubs.map(c => `
    <div class="flex justify-between items-center gap-3 border p-3 rounded">
      <div class="min-w-0">
        <p class="font-bold text-sm flex items-center gap-1.5"><i class="ph ph-buildings"></i> ${c.club_name} <span class="text-xs font-semibold text-indigo-600">(${c.category})</span></p>
        <p class="text-xs text-slate-600 truncate">${c.description}</p>
      </div>
      <button onclick="fillClubForm('${c._id}')" class="shrink-0 bg-indigo-500 hover:bg-indigo-600 text-white px-3 py-1 rounded text-xs flex items-center gap-1"><i class="ph ph-pencil-simple"></i> Edit</button>
    </div>`).join("");
}

function fillClubForm(id) {
  const c = allClubs.find(x => x._id === id);
  if (!c) return;
  editingClubId = id;
  document.getElementById("club-name").value = c.club_name;
  document.getElementById("club-category").value = c.category;
  document.getElementById("club-desc").value = c.description;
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

document.getElementById("club-form").onsubmit = async (e) => {
  e.preventDefault();
  const body = {
    user_id: currentUser.id,
    club_name: document.getElementById("club-name").value,
    category: document.getElementById("club-category").value,
    description: document.getElementById("club-desc").value
  };
  const res = await fetch(editingClubId ? `${API_URL}/clubs/${editingClubId}` : `${API_URL}/clubs`, {
    method: editingClubId ? "PATCH" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (res.ok) {
    resetClubForm();
    loadClubManage();          // refresh manage list
    loadClubsAndMemberships(); // refresh clubs grid + form dropdowns
  } else {
    alert(data.error);
  }
};

// ================= Executive: User Manager =================
let allUsers = [];

async function loadUsers() {
  const res = await fetch(`${API_URL}/users?user_id=${currentUser.id}`);
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    alert(data.error || "Failed to load users.");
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
  if (!confirm(`Change this user to ${next}?`)) return;
  const res = await fetch(`${API_URL}/users/${id}/role`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: currentUser.id, role: next })
  });
  const data = await res.json();
  if (res.ok) {
    loadUsers();
  } else {
    alert(data.error);
  }
}

async function deleteUser(id) {
  if (!confirm("Delete this user? Their memberships and posted notices will be removed too.")) return;
  const res = await fetch(`${API_URL}/users/${id}`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: currentUser.id })
  });
  const data = await res.json();
  if (res.ok) {
    alert(data.message);
    loadUsers();
  } else {
    alert(data.error);
  }
}

function downloadPDF() {
  window.open(`${API_URL}/events/portfolio/${currentUser.id}`, "_blank");
}