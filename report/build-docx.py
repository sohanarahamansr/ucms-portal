# -*- coding: utf-8 -*-
"""
Builds report/UCHMS-Project-Report.docx — a SHORTENED, fully editable A4 report
(Times New Roman 12 pt body / 14 pt headings) with:
  - real CBIU logo + submission details on the cover
  - field-based Table of Contents (updates automatically when opened in Word)
  - PAGE field in the footer (cover page has no number)
  - landscape sections for the wide design diagrams
Run:  python report/build-docx.py
"""
import os
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.section import WD_ORIENT, WD_SECTION
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = os.path.join(ROOT, "report", "images")
DES = os.path.join(ROOT, "report", "design")
OUT = os.path.join(ROOT, "report", "UCHMS-Project-Report.docx")

FONT = "Times New Roman"

# ---------------------------------------------------------------- helpers ----
def set_font(style, size, bold=False, color=(0, 0, 0)):
    style.font.name = FONT
    style.font.size = Pt(size)
    style.font.bold = bold
    style.font.color.rgb = RGBColor(*color)
    rpr = style.element.get_or_add_rPr()
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.append(rfonts)
    for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        rfonts.set(qn(attr), FONT)


def shade(element, fill):
    pr = element._p.get_or_add_pPr() if hasattr(element, "_p") else element._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:fill"), fill)
    pr.append(shd)


def para(doc, text="", size=12, bold=False, italic=False, align=None,
         space_after=6, space_before=0, color=(0, 0, 0)):
    p = doc.add_paragraph()
    if text:
        r = p.add_run(text)
        r.font.name = FONT
        r.font.size = Pt(size)
        r.bold = bold
        r.italic = italic
        r.font.color.rgb = RGBColor(*color)
    pf = p.paragraph_format
    pf.space_after = Pt(space_after)
    pf.space_before = Pt(space_before)
    if align is not None:
        p.alignment = align
    return p


def body(doc, text):
    p = para(doc, text, size=12, space_after=8)
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    return p


def bullet(doc, text):
    p = doc.add_paragraph(style="List Bullet")
    r = p.add_run(text)
    r.font.name = FONT
    r.font.size = Pt(12)
    p.paragraph_format.space_after = Pt(3)
    return p


def heading(doc, text, level=1):
    h = doc.add_heading(text, level=level)
    for r in h.runs:
        r.font.name = FONT
        r.font.color.rgb = RGBColor(0, 0, 0)
    h.paragraph_format.space_before = Pt(14 if level == 1 else 10)
    h.paragraph_format.space_after = Pt(6)
    h.paragraph_format.keep_with_next = True   # never orphan a heading
    if level == 1:
        h.alignment = WD_ALIGN_PARAGRAPH.CENTER
    return h


def figure(doc, path, caption, width_cm):
    doc.add_picture(path, width=Cm(width_cm))
    img_p = doc.paragraphs[-1]
    img_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    img_p.paragraph_format.space_after = Pt(2)
    img_p.paragraph_format.keep_with_next = True   # image stays with its caption
    c = para(doc, caption, size=10.5, italic=True,
             align=WD_ALIGN_PARAGRAPH.CENTER, space_after=10)
    return c


def new_section(doc, landscape):
    s = doc.add_section(WD_SECTION.NEW_PAGE)
    if landscape:
        s.orientation = WD_ORIENT.LANDSCAPE
        s.page_width, s.page_height = Cm(29.7), Cm(21.0)
        s.top_margin = s.bottom_margin = Cm(2.0)
        s.left_margin = s.right_margin = Cm(2.0)
    else:
        s.orientation = WD_ORIENT.PORTRAIT
        s.page_width, s.page_height = Cm(21.0), Cm(29.7)
        s.top_margin = s.bottom_margin = Cm(2.5)
        s.left_margin = s.right_margin = Cm(2.5)
    return s


def table(doc, headers, rows, font_size=10):
    t = doc.add_table(rows=1, cols=len(headers))
    t.style = "Table Grid"
    t.autofit = True
    hdr = t.rows[0]
    trPr = hdr._tr.get_or_add_trPr()
    th = OxmlElement("w:tblHeader")
    th.set(qn("w:val"), "true")
    trPr.append(th)
    for i, h in enumerate(headers):
        c = hdr.cells[i]
        c.text = ""
        r = c.paragraphs[0].add_run(h)
        r.bold = True
        r.font.name = FONT
        r.font.size = Pt(font_size)
        c.paragraphs[0].paragraph_format.space_after = Pt(2)
        shade(c, "D9E2F3")
    for row in rows:
        cells = t.add_row().cells
        for i, val in enumerate(row):
            cells[i].text = ""
            r = cells[i].paragraphs[0].add_run(str(val))
            r.font.name = FONT
            r.font.size = Pt(font_size)
            cells[i].paragraphs[0].paragraph_format.space_after = Pt(2)
    para(doc, "", size=6, space_after=6)
    return t


def code(doc, text):
    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.space_after = Pt(8)
    pf.line_spacing = 1.0
    pf.keep_together = True          # never split a code block across pages
    shade(p, "F1F5F9")
    r = p.add_run(text)
    r.font.name = "Consolas"
    r.font.size = Pt(8.5)
    return p


def field(run, instr, placeholder="1"):
    """Turn a run into a Word field: begin / instr / separate / text / end."""
    b = OxmlElement("w:fldChar"); b.set(qn("w:fldCharType"), "begin")
    i = OxmlElement("w:instrText"); i.set(qn("xml:space"), "preserve"); i.text = instr
    s = OxmlElement("w:fldChar"); s.set(qn("w:fldCharType"), "separate")
    t = OxmlElement("w:t"); t.text = placeholder
    e = OxmlElement("w:fldChar"); e.set(qn("w:fldCharType"), "end")
    for el in (b, i, s, t, e):
        run._r.append(el)


def page_break(doc):
    doc.add_page_break()


# ------------------------------------------------------------------ build ----
doc = Document()

# base styles
set_font(doc.styles["Normal"], 12)
doc.styles["Normal"].paragraph_format.space_after = Pt(6)
set_font(doc.styles["Heading 1"], 14, bold=True)
set_font(doc.styles["Heading 2"], 14, bold=True)
set_font(doc.styles["Heading 3"], 12, bold=True)
set_font(doc.styles["List Bullet"], 12)

sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21.0), Cm(29.7)          # A4 portrait
sec.top_margin = sec.bottom_margin = Cm(2.5)
sec.left_margin = sec.right_margin = Cm(2.5)
sec.different_first_page_header_footer = True                   # cover: no number

# footer page number (centered) — shared by every linked section
fp = sec.footer.paragraphs[0]
fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
field(fp.add_run(), "PAGE", "1")

doc.core_properties.title = "Design and Implementation of a University Club Management System (UCHMS)"
doc.core_properties.author = "Sohana Rahaman"

# ---- cover page ------------------------------------------------------------
doc.add_picture(os.path.join(IMG, "cbiu-logo.png"), width=Cm(4.0))
doc.paragraphs[-1].alignment = WD_ALIGN_PARAGRAPH.CENTER
doc.paragraphs[-1].paragraph_format.space_after = Pt(4)

para(doc, "COX'S BAZAR INTERNATIONAL UNIVERSITY", size=17, bold=True,
     align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2)
para(doc, "Enlightening Tomorrow", size=11, italic=True,
     align=WD_ALIGN_PARAGRAPH.CENTER, space_after=8)
para(doc, "Department of Computer Science and Engineering", size=13,
     align=WD_ALIGN_PARAGRAPH.CENTER, space_after=18)

para(doc, "PROJECT REPORT", size=14, bold=True,
     align=WD_ALIGN_PARAGRAPH.CENTER, space_after=6)
para(doc, "Design and Implementation of a University Club\nManagement System (UCHMS)",
     size=15, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=16)

para(doc, "Course: Mobile Application Development Lab", size=12,
     align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2)
para(doc, "Course Code: 4203", size=12,
     align=WD_ALIGN_PARAGRAPH.CENTER, space_after=20)

para(doc, "Submitted by:", size=12, bold=True,
     align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2)
para(doc, "Sohana Rahaman", size=13, bold=True,
     align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2)
para(doc, "Student ID: 0752320005101001", size=12,
     align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2)
para(doc, "Program: BSc. in CSE    Batch: R-20", size=12,
     align=WD_ALIGN_PARAGRAPH.CENTER, space_after=16)

para(doc, "Submitted to:", size=12, bold=True,
     align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2)
para(doc, "Israt Zaman", size=13, bold=True,
     align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2)
para(doc, "Adjunct Lecturer", size=12,
     align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2)
para(doc, "Course: Mobile Application Development Lab", size=12,
     align=WD_ALIGN_PARAGRAPH.CENTER, space_after=16)

para(doc, "Submission Date: 15/12/2026", size=12, bold=True,
     align=WD_ALIGN_PARAGRAPH.CENTER, space_after=0)

page_break(doc)

# ---- declaration -----------------------------------------------------------
heading(doc, "DECLARATION", level=1)
body(doc,
     'I hereby declare that this project report entitled "Design and Implementation of a '
     'University Club Management System (UCHMS)" submitted to Ms. Israt Zaman, Adjunct '
     "Lecturer, as part of the course Mobile Application Development Lab (Course Code: 4203), "
     "is a record of the original work carried out by me under her guidance. It has not been "
     "submitted, in whole or in part, for any other degree, diploma, or certificate of this or "
     "any other institution. All sources of information used have been acknowledged in this report.")
para(doc, "", space_after=14)
para(doc, "Name: Sohana Rahaman", size=12, space_after=4)
para(doc, "Student ID: 0752320005101001", size=12, space_after=4)
para(doc, "Program: BSc. in CSE, Batch: R-20", size=12, space_after=4)
para(doc, "Date: 15/12/2026", size=12, space_after=4)

page_break(doc)

# ---- abstract --------------------------------------------------------------
heading(doc, "ABSTRACT", level=1)
body(doc,
     "The University Club Management System (UCHMS) is a full-stack web and Android "
     "application that digitizes the everyday operation of university clubs. Students register "
     "with their university credentials, browse clubs, apply for membership, RSVP to events, "
     "and track their own attendance, while executives manage club profiles, approve or reject "
     "applications, publish notices, create events, and mark attendance for any registered "
     "participant. The system enforces security through bcrypt password hashing, JWT-based "
     "authentication with a brute-force lockout, and role-based access control that restricts "
     "executive functions to executive accounts. Additional features include a chart-based "
     "attendance analytics dashboard, a machine-readable PDF participation portfolio for "
     "students, and an offline-capable Android build produced with Capacitor. The implemented "
     "system was verified through automated API test assertions and manual browser testing of "
     "all user-interface pages.")

page_break(doc)

# ---- table of contents (field) --------------------------------------------
para(doc, "TABLE OF CONTENTS", size=14, bold=True,
     align=WD_ALIGN_PARAGRAPH.CENTER, space_after=10)
toc_p = doc.add_paragraph()
field(toc_p.add_run(),
      'TOC \\o "1-2" \\h \\z \\u',
      "Right-click and choose \u201cUpdate Field\u201d to generate the table of contents.")
page_break(doc)

# ---- chapter 1 -------------------------------------------------------------
heading(doc, "CHAPTER 1: INTRODUCTION", level=1)

heading(doc, "1.1 Background", level=2)
body(doc,
     "Universities host dozens of clubs — cultural, technical, literary, and sports — whose "
     "activities are central to student life. Managing membership, announcements, events, and "
     "attendance manually is error-prone and opaque. The University Club Management System "
     "(UCHMS) is a full-stack web and Android application that centralizes these activities in "
     "a single authenticated portal, with role-based dashboards for students and executives, "
     "secure authentication, and participation reporting.")

heading(doc, "1.2 Problem Statement", level=2)
body(doc,
     "Club records are scattered across paper registers, spreadsheets, and social-media groups. "
     "Membership approvals are slow and untraceable, notices are frequently missed, attendance "
     "is recorded manually with no participation history, and there is no secure, auditable way "
     "to know who took part in which activity.")

heading(doc, "1.3 Objectives", level=2)
for b in [
    "Centralize club, membership, notice, event, and attendance data in one portal.",
    "Provide role-based interfaces for students and club executives.",
    "Digitize the membership workflow: apply, review, approve, or reject online.",
    "Track event RSVPs and attendance, with analytics for executives.",
    "Secure the system with hashed passwords, JWT sessions, and brute-force lockout.",
    "Deliver an installable Android app alongside the web portal.",
]:
    bullet(doc, b)

heading(doc, "1.4 Scope and Limitations", level=2)
body(doc, "Scope:")
for b in [
    "Single-university portal with five seeded core clubs and department-based eligibility.",
    "Membership applications, notices, event RSVP, attendance marking, analytics, and a PDF portfolio.",
    "Responsive web app plus an Android app built with Capacitor.",
]:
    bullet(doc, b)
body(doc, "Limitations:")
for b in [
    "No online payment, email, or SMS notifications.",
    "Eligibility is limited to the department attribute (no batch or section level rules).",
    "Requires internet connectivity to synchronize data.",
]:
    bullet(doc, b)

# ---- chapter 2 -------------------------------------------------------------
heading(doc, "CHAPTER 2: SYSTEM ANALYSIS AND REQUIREMENTS", level=1)

heading(doc, "2.1 Existing System", level=2)
body(doc,
     "Universities typically manage clubs on paper and social media: membership lists in "
     "notebooks or spreadsheets, notices in social-media groups, attendance in printed "
     "registers, and event participation tracked informally. This approach loses records, "
     "offers no search or participation history, gives no visibility to faculty, and provides "
     "no way to measure student involvement.")

heading(doc, "2.2 Proposed System", level=2)
body(doc,
     "UCHMS replaces these fragmented processes with a single authenticated portal. Students "
     "register with their university ID and department, browse clubs, apply for membership, "
     "RSVP to events, and download a PDF participation portfolio. Executives get dashboards to "
     "approve memberships, publish notices, create events, mark attendance for any registrant, "
     "and view analytics. The system enforces role-based access with JWT and protects accounts "
     "with bcrypt hashing and a brute-force lockout.")

heading(doc, "2.3 Functional Requirements", level=2)
table(doc, ["ID", "Functional Requirement"], [
    ["FR-01", "Register and log in with university credentials; sessions secured by JWT."],
    ["FR-02", "Browse and search the club directory with category and eligibility details."],
    ["FR-03", "Apply for membership; executives approve or reject pending applications."],
    ["FR-04", "Executives publish and edit notices; members view notices of their clubs."],
    ["FR-05", "Executives create events; students RSVP to events they are eligible for."],
    ["FR-06", "Executives mark attendance for any registrant; students view their own record."],
    ["FR-07", "Chart-based attendance analytics dashboard for executives."],
    ["FR-08", "Executives manage user roles (promote/demote) and delete accounts."],
    ["FR-09", "Download a machine-readable PDF participation portfolio."],
])

heading(doc, "2.4 Non-Functional Requirements", level=2)
table(doc, ["Category", "Requirement"], [
    ["Security", "bcrypt password hashing, JWT on every protected route, 10-attempt login lockout."],
    ["Performance", "API responses under 2 seconds; all static assets served locally (no CDN)."],
    ["Usability", "Responsive Tailwind UI, role-based dashboards, minimal clicks per task."],
    ["Reliability", "Idempotent club seeding, MongoDB Atlas backups, automated API test suite."],
])

heading(doc, "2.5 Hardware and Software Requirements", level=2)
table(doc, ["Category", "Details"], [
    ["Client hardware", "Any PC or Android phone with 4 GB RAM and 1 Mbps internet."],
    ["Server", "Vercel (serverless Node.js) and MongoDB Atlas cloud database."],
    ["Development", "Windows 10/11, VS Code, Node.js, Git, Chrome, Android Studio."],
    ["Software stack", "Express 5, Mongoose, Tailwind CSS, Capacitor 9, pdfkit."],
])

# ---- chapter 3 (figures on landscape pages) --------------------------------
heading(doc, "CHAPTER 3: SYSTEM DESIGN", level=1)
body(doc,
     "This chapter presents the design of UCHMS: the use case diagram, activity flow charts, "
     "the entity-relationship model, and the database schema. The diagrams are placed on "
     "landscape pages for readability.")

new_section(doc, landscape=True)

heading(doc, "3.1 Use Case Diagram", level=2)
lead = body(doc, "Actors: Student, Executive, and the System (authentication and lockout).")
lead.paragraph_format.keep_with_next = True
figure(doc, os.path.join(DES, "fig-3.1-use-case-diagram.jpeg"),
       "Figure 3.1: Use case diagram of the UCHMS portal.", 19.7)

new_section(doc, landscape=False)

heading(doc, "3.2 Activity / Flow Charts", level=2)
figure(doc, os.path.join(DES, "fig-3.2a-activity-login.jpeg"),
       "Figure 3.2a: Activity flow of login with brute-force lockout.", 15.5)
figure(doc, os.path.join(DES, "fig-3.2b-activity-apply.jpeg"),
       "Figure 3.2b: Activity flow of membership application and approval.", 15.5)

new_section(doc, landscape=True)

heading(doc, "3.3 E-R Diagram", level=2)
figure(doc, os.path.join(DES, "fig-3.3-er-diagram.jpeg"),
       "Figure 3.3: Entity-relationship diagram of the UCHMS database.", 20.3)

new_section(doc, landscape=False)

heading(doc, "3.4 Database Schema", level=2)
body(doc, "The MongoDB schema consists of the following collections (snake_case fields):")

para(doc, "Table 3.1: users", size=11, bold=True, space_before=6, space_after=3)
table(doc, ["Field", "Type", "Description"], [
    ["_id", "ObjectId", "Primary key"],
    ["name", "String", "Full name"],
    ["email", "String", "Unique login e-mail"],
    ["password_hash", "String", "bcrypt hash"],
    ["student_id", "String", "University student ID"],
    ["department", "String", "e.g. CSE, EEE, BBA"],
    ["role", "String", "student | executive"],
    ["failed_login_attempts", "Number", "Brute-force counter"],
    ["locked_until", "Date", "Lockout expiry (10 min)"],
])

para(doc, "Table 3.2: clubs", size=11, bold=True, space_before=6, space_after=3)
table(doc, ["Field", "Type", "Description"], [
    ["_id", "ObjectId", "Primary key"],
    ["club_name", "String", "Unique name"],
    ["category", "String", "e.g. Arts & Culture"],
    ["description", "String", "Club summary"],
    ["eligibility_departments", "[String]", "Departments allowed to apply"],
    ["created_by", "ObjectId", "Reference to users"],
])

para(doc, "Table 3.3: memberships", size=11, bold=True, space_before=6, space_after=3)
table(doc, ["Field", "Type", "Description"], [
    ["_id", "ObjectId", "Primary key"],
    ["user_id", "ObjectId", "Reference to users"],
    ["club_id", "ObjectId", "Reference to clubs"],
    ["status", "String", "pending | approved | rejected"],
    ["reviewed_by", "ObjectId", "Executive who decided"],
])

para(doc, "Table 3.4: events", size=11, bold=True, space_before=6, space_after=3)
table(doc, ["Field", "Type", "Description"], [
    ["_id", "ObjectId", "Primary key"],
    ["title / description", "String", "Event details"],
    ["event_date", "Date", "Scheduled date and time"],
    ["venue", "String", "Location"],
    ["club_id", "ObjectId", "Reference to clubs"],
    ["registration_records[]", "Sub-document", "user_id, registered_at, attended_status, role"],
])

para(doc, "Table 3.5: notices", size=11, bold=True, space_before=6, space_after=3)
table(doc, ["Field", "Type", "Description"], [
    ["_id", "ObjectId", "Primary key"],
    ["club_id", "ObjectId", "Reference to clubs"],
    ["title / body", "String", "Notice content"],
    ["posted_by", "ObjectId", "Executive who posted"],
    ["posted_at", "Date", "Creation time"],
])

# ---- chapter 4 -------------------------------------------------------------
heading(doc, "CHAPTER 4: IMPLEMENTATION", level=1)

heading(doc, "4.1 Technology Stack", level=2)
table(doc, ["Layer", "Technology"], [
    ["Frontend (web)", "HTML5, Tailwind CSS (vendored), vanilla JavaScript, Phosphor icons, flatpickr, Chart.js"],
    ["Mobile app", "Capacitor 9 wrapping the web app into an Android APK"],
    ["Backend", "Node.js with Express 5 (CommonJS), REST API under /api"],
    ["Database", "MongoDB Atlas with Mongoose 9 ODM"],
    ["Security", "jsonwebtoken (JWT), bcryptjs hashing, express-rate-limit lockout"],
    ["PDF portfolio", "pdfkit server-side generation"],
    ["Deployment", "Vercel serverless functions; LAN dev server for testing"],
])

heading(doc, "4.2 UI Screenshots", level=2)
lead42 = body(doc, "Figures 4.1–4.6 show the principal screens of the portal.")
lead42.paragraph_format.keep_with_next = True
figure(doc, os.path.join(IMG, "01-login.jpeg"),
       "Figure 4.1: Login page with brute-force protection.", 15.5)
figure(doc, os.path.join(IMG, "03-clubs-exec.jpeg"),
       "Figure 4.2: Club management view for executives.", 15.5)
figure(doc, os.path.join(IMG, "05-events-exec.jpeg"),
       "Figure 4.3: Event creation and management for executives.", 15.5)
figure(doc, os.path.join(IMG, "07-attendance-exec.jpeg"),
       "Figure 4.4: Attendance analytics dashboard (executive).", 15.5)
figure(doc, os.path.join(IMG, "09-approvals-exec.jpeg"),
       "Figure 4.5: Membership approval queue (executive).", 15.5)
figure(doc, os.path.join(IMG, "13-clubs-student.jpeg"),
       "Figure 4.6: Club directory in student view with Apply button.", 15.5)

heading(doc, "4.3 Key Code Snippets", level=2)
body(doc, "Only the logic of the most important features is reproduced below.")
snip1 = para(doc, "Snippet 1 — JWT verification middleware applied to every protected route "
                  "(backend/utils/requireAuth.js):", size=11, italic=True, space_after=3)
snip1.paragraph_format.keep_with_next = True
code(doc, """const jwt = require('jsonwebtoken');

// Verifies the JWT on every API request except register/login.
// Accepts `Authorization: Bearer <token>` or `?token=<token>` (PDF link).
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ')
    ? header.slice(7)
    : (req.query.token || null);
  if (!token)
    return res.status(401).json({ error: 'Authentication required. Please login again.' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.auth_user_id = payload.id;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired session. Please login again.' });
  }
}

module.exports = requireAuth;""")

snip2 = para(doc, "Snippet 2 — login with brute-force lockout (backend/routes/authRoutes.js):",
             size=11, italic=True, space_after=3)
snip2.paragraph_format.keep_with_next = True
code(doc, """router.post('/login', authLimiter, async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email });
  if (!user) return res.status(400).json({ error: 'Invalid credentials.' });

  // Reject while the account is still locked (even a correct password)
  if (user.locked_until && user.locked_until > new Date()) {
    const mins = Math.ceil((user.locked_until - Date.now()) / 60000);
    return res.status(429).json({ error: `Account locked. Try again in ${mins} minute(s).` });
  }

  const isMatch = await bcrypt.compare(password, user.password_hash);
  if (!isMatch) {
    user.failed_login_attempts = (user.failed_login_attempts || 0) + 1;
    if (user.failed_login_attempts >= MAX_FAILED_ATTEMPTS) {      // 10 wrong passwords
      user.locked_until = new Date(Date.now() + LOCK_MINUTES * 60000); // lock 10 minutes
      user.failed_login_attempts = 0;
      await user.save();
      return res.status(429).json({ error: '10 wrong passwords. Account locked for 10 minutes.' });
    }
    await user.save();
    const left = MAX_FAILED_ATTEMPTS - user.failed_login_attempts;
    return res.status(401).json({ error: `Invalid credentials. ${left} attempt(s) left.` });
  }

  // Success — clear previous failures, issue a 7-day token
  user.failed_login_attempts = 0; user.locked_until = null;
  await user.save();
  const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: user._id, email: user.email, role: user.role } });
});""")

# ---- chapter 5 -------------------------------------------------------------
heading(doc, "CHAPTER 5: TESTING", level=1)
heading(doc, "5.1 Test Cases", level=2)
body(doc,
     "Testing was performed against the live backend (Express + MongoDB Atlas) using an "
     "automated Node.js test script covering authentication, authorization, and data-integrity "
     "scenarios, plus manual browser testing of all pages. The five most important test cases "
     "are listed below.")
table(doc, ["Test Case ID", "Input Data", "Expected Result", "Actual Result", "Status"], [
    ["TC-01", "GET /api/clubs with no Authorization header",
     "HTTP 401 Unauthorized",
     "HTTP 401 \"Authentication required. Please login again.\"", "PASS"],
    ["TC-02", "GET /api/events/:id/registrants with a student's JWT",
     "HTTP 403 Forbidden — students are not executives",
     "HTTP 403 Forbidden", "PASS"],
    ["TC-03", "PATCH /api/events/:id/attendance with executive JWT, target_user_id and attended_status=true",
     "HTTP 200; the student's record shows attended=true",
     "HTTP 200; record updated to attended=true", "PASS"],
    ["TC-04", "10 consecutive wrong passwords, then a correct password",
     "11th attempt rejected with HTTP 429 even though the password is correct",
     "Attempts 1–10 → 400/401 with countdown; 11th → 429; unlocks after 10 minutes", "PASS"],
    ["TC-05", "POST /api/clubs/apply as a student of department DEMO to a club restricted to CSE",
     "HTTP 403 with a department-restriction message",
     "HTTP 403 \"This club is restricted to CSE...\"", "PASS"],
], font_size=9)

# ---- chapter 6 -------------------------------------------------------------
heading(doc, "CHAPTER 6: CONCLUSION AND FUTURE SCOPE", level=1)
heading(doc, "6.1 Conclusion", level=2)
body(doc,
     "UCHMS demonstrates how routine university club operations can be digitized end to end: "
     "secure authentication, membership workflows, event and attendance tracking, analytics, "
     "and reporting, delivered as a responsive web portal and an installable Android app. All "
     "functional requirements were verified through automated API tests and manual UI testing, "
     "confirming that the system is usable and reliable for day-to-day club management.")

heading(doc, "6.2 Future Scope", level=2)
for b in [
    "Push, e-mail, and SMS notifications for notices and events.",
    "Online payment for club fees and event tickets.",
    "Multi-department and multi-university support with fine-grained eligibility rules.",
    "Advanced analytics with CSV/PDF exports and offline sync for the Android app.",
]:
    bullet(doc, b)

# ---- references ------------------------------------------------------------
heading(doc, "REFERENCES", level=1)
refs = [
    "Node.js Foundation, “Node.js Documentation,” https://nodejs.org/en/docs",
    "Express.js, “Express Guide,” https://expressjs.com/guide",
    "Mongoose ODM, “Mongoose Documentation,” https://mongoosejs.com/docs",
    "MongoDB, “MongoDB Manual,” https://www.mongodb.com/docs/manual/",
    "Auth0, “Introduction to JSON Web Tokens,” https://jwt.io/introduction",
    "OWASP, “JSON Web Token (JWT) Cheat Sheet,” https://cheatsheetseries.owasp.org/",
    "bcryptjs, “bcrypt for Node.js,” https://www.npmjs.com/package/bcryptjs",
    "Tailwind CSS, “Documentation,” https://tailwindcss.com/docs",
    "Chart.js, “Documentation,” https://www.chartjs.org/docs",
    "Capacitor, “Capacitor Documentation,” https://capacitorjs.com/docs",
    "pdfkit, “A JavaScript PDF generation library,” https://pdfkit.org/",
    "Phosphor Icons, “Icon Library,” https://phosphoricons.com/",
    "flatpickr, “JavaScript Date Picker,” https://flatpickr.js.org/",
]
for i, r in enumerate(refs, 1):
    p = para(doc, f"{i}. {r}", size=11, space_after=3)

para(doc, "— End of Report —", size=11, italic=True,
     align=WD_ALIGN_PARAGRAPH.CENTER, space_before=10)

# ---- ask Word to update fields (TOC + page numbers) on open ----------------
for p in doc.paragraphs:                      # "Table 3.x" labels stay with tables
    if p.text.startswith("Table 3."):
        p.paragraph_format.keep_with_next = True

settings = doc.settings.element
if settings.find(qn("w:updateFields")) is None:
    upd = OxmlElement("w:updateFields")
    upd.set(qn("w:val"), "true")
    compat = settings.find(qn("w:compat"))
    if compat is not None:
        compat.addprevious(upd)
    else:
        settings.append(upd)

doc.save(OUT)
print("Wrote", OUT)
