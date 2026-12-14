#!/usr/bin/env node
/*
 * Builds report/UCHMS-Project-Report.pdf from UCHMS-Project-Report.html.
 *
 * Two-pass approach: Chrome's print-to-PDF does not renumber a hand-written
 * table of contents, so pass 1 renders the document, we read back the real
 * page number of every heading, patch the ToC spans in the HTML, then render
 * the final PDF and verify that every listed number matches reality.
 *
 * Usage:  node report/build-report.js
 * Needs:  Google Chrome + the pdf-parse package (backend/node_modules).
 */
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const HTML = path.join(__dirname, "UCHMS-Project-Report.html");
const FINAL = path.join(__dirname, "UCHMS-Project-Report.pdf");
const PASS1 = path.join(require("os").tmpdir(), "uchms-report-pass1.pdf");
const CHROME =
  process.env.CHROME_PATH ||
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

let PDFParse;
try {
  ({ PDFParse } = require("pdf-parse"));
} catch {
  ({ PDFParse } = require(path.join(ROOT, "backend", "node_modules", "pdf-parse")));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// key -> { re, range } — "before"/"after" = relative to the ToC page
const KEYS = {
  decl: { re: /DECLARATION/, range: "before" },
  ack: { re: /ACKNOWLEDGEMENT/, range: "before" },
  abstract: { re: /ABSTRACT/, range: "before" },
  ch1: { re: /CHAPTER\s+1:\s*INTRODUCTION/, range: "after" },
  s11: { re: /1\.1\s+Background/, range: "after" },
  s12: { re: /1\.2\s+Problem\s+Statement/, range: "after" },
  s13: { re: /1\.3\s+Objectives/, range: "after" },
  s14: { re: /1\.4\s+Scope\s+&\s+Limitations/, range: "after" },
  ch2: { re: /CHAPTER\s+2:\s*SYSTEM\s+ANALYSIS\s+&\s+REQUIREMENTS/, range: "after" },
  s21: { re: /2\.1\s+Existing\s+System/, range: "after" },
  s22: { re: /2\.2\s+Proposed\s+System/, range: "after" },
  s23: { re: /2\.3\s+Functional\s+Requirements/, range: "after" },
  s24: { re: /2\.4\s+Non-Functional\s+Requirements/, range: "after" },
  s25: { re: /2\.5\s+Hardware\s+&\s+Software\s+Requirements/, range: "after" },
  ch3: { re: /CHAPTER\s+3:\s*SYSTEM\s+DESIGN/, range: "after" },
  s31: { re: /3\.1\s+Use\s+Case\s+Diagram/, range: "after" },
  s32: { re: /3\.2\s+Activity\s+\/\s+Flow\s+Chart/, range: "after" },
  s33: { re: /3\.3\s+E-R\s+Diagram/, range: "after" },
  s34: { re: /3\.4\s+Database\s+Schema/, range: "after" },
  ch4: { re: /CHAPTER\s+4:\s*IMPLEMENTATION/, range: "after" },
  s41: { re: /4\.1\s+Technology\s+Stack\s+Description/, range: "after" },
  s42: { re: /4\.2\s+UI\s+Screenshots/, range: "after" },
  s43: { re: /4\.3\s+Key\s+Code\s+Snippets/, range: "after" },
  ch5: { re: /CHAPTER\s+5:\s*TESTING/, range: "after" },
  s51: { re: /5\.1\s+Test\s+Cases/, range: "after" },
  ch6: { re: /CHAPTER\s+6:\s*CONCLUSION\s+&\s+FUTURE\s+SCOPE/, range: "after" },
  s61: { re: /6\.1\s+Conclusion/, range: "after" },
  s62: { re: /6\.2\s+Future\s+Scope/, range: "after" },
  refs: { re: /REFERENCES/, range: "after" },
};

async function printToPdf(htmlPath, pdfPath) {
  if (fs.existsSync(pdfPath)) fs.unlinkSync(pdfPath);
  const url =
    "file:///" + htmlPath.replace(/\\/g, "/").replace(/ /g, "%20");
  execFileSync(
    CHROME,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--no-first-run",
      `--print-to-pdf=${pdfPath}`,
      "--no-pdf-header-footer",
      url,
    ],
    { stdio: "ignore", timeout: 180000 }
  );
  let last = -1,
    stable = 0;
  for (let i = 0; i < 100 && stable < 3; i++) {
    await sleep(100);
    if (!fs.existsSync(pdfPath)) continue;
    const s = fs.statSync(pdfPath).size;
    if (s > 0 && s === last) stable++;
    else {
      stable = 0;
      last = s;
    }
  }
  if (!fs.existsSync(pdfPath) || fs.statSync(pdfPath).size === 0)
    throw new Error("Chrome did not produce " + pdfPath);
}

async function extractPages(pdfPath) {
  const parser = new PDFParse({ data: fs.readFileSync(pdfPath) });
  const r = await parser.getText();
  await parser.destroy();
  return (r.pages || []).map((p) => (p.text || "").replace(/\s+/g, " ").trim());
}

function tocLike(pageText) {
  // a spilled-over ToC page matches many section headings at once
  let n = 0;
  for (const s of Object.values(KEYS))
    if (s.range === "after" && s.re.test(pageText)) n++;
  return n >= 8;
}

function findPages(pages) {
  const tocIdx = pages.findIndex((t) => t.includes("TABLE OF CONTENTS"));
  if (tocIdx < 0) throw new Error("ToC page not found in rendered PDF");
  let bodyStart = tocIdx + 1;
  while (bodyStart < pages.length && tocLike(pages[bodyStart])) bodyStart++;
  const found = {};
  const missing = [];
  for (const [key, spec] of Object.entries(KEYS)) {
    let hit;
    if (spec.range === "before") {
      hit = pages.findIndex((t, i) => i < tocIdx && spec.re.test(t));
    } else {
      hit = pages.findIndex((t, i) => i >= bodyStart && spec.re.test(t));
    }
    if (hit < 0) missing.push(key);
    else found[key] = hit + 1;
  }
  return { found, missing, tocPage: tocIdx + 1 };
}

async function main() {
  console.log("Pass 1 — rendering draft PDF ...");
  await printToPdf(HTML, PASS1);
  const pages1 = await extractPages(PASS1);
  console.log(`  draft pages: ${pages1.length}`);
  console.log(`  cover starts with: "${pages1[0].slice(0, 60)}..."`);

  const { found, missing, tocPage } = findPages(pages1);
  if (missing.length)
    throw new Error("Headings not found in draft: " + missing.join(", "));
  console.log(`  ToC is on page ${tocPage}`);
  console.log("  heading pages:", JSON.stringify(found));

  let html = fs.readFileSync(HTML, "utf8");
  for (const [key, page] of Object.entries(found)) {
    const re = new RegExp(`(<span class="pg" data-key="${key}">)[^<]*(</span>)`);
    if (!re.test(html)) throw new Error(`ToC span missing for key: ${key}`);
    html = html.replace(re, `$1${page}$2`);
  }
  fs.writeFileSync(HTML, html);
  console.log("  ToC page numbers patched into HTML.");

  console.log("Pass 2 — rendering final PDF ...");
  await printToPdf(HTML, FINAL);
  const pages2 = await extractPages(FINAL);
  const { found: found2, missing: missing2 } = findPages(pages2);
  if (missing2.length)
    throw new Error("Headings not found in final: " + missing2.join(", "));

  let ok = true;
  for (const [key, actual] of Object.entries(found2)) {
    const m = html.match(new RegExp(`data-key="${key}">(\\d+)<`));
    const listed = m ? Number(m[1]) : null;
    if (listed !== actual) {
      ok = false;
      console.error(`  MISMATCH ${key}: ToC says ${listed}, actual page ${actual}`);
    }
  }

  fs.unlinkSync(PASS1);
  console.log(`\nFinal PDF: ${FINAL}`);
  console.log(`Pages: ${pages2.length}`);
  console.log(ok ? "ToC page numbers VERIFIED against final PDF." : "VERIFICATION FAILED");
  process.exit(ok ? 0 : 1);
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
