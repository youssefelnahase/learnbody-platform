import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";
import path from "node:path";
import en from "@/messages/en.json";
import ar from "@/messages/ar.json";
import {
  buildCertificateUpsertRow,
  buildExamSet,
  certificateCode,
  certificateDisplayName,
  certificateR2Key,
  examGate,
  examPassed,
  lessonsToRevise,
} from "@/lib/exam";
import { buildCertificatePdf } from "@/lib/certificate-pdf";
import type { Question } from "@/lib/types";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string) => readFileSync(path.join(repoRoot, rel), "utf8");
const migration006 = read("supabase/migrations/006_exam_certificates.sql");

const makeQuestion = (over: Partial<Question> = {}): Question => ({
  id: "q1",
  lesson_id: "lesson-1",
  question_en: "Which structure turns a stimulus into a signal?",
  question_ar: null,
  options_en: ["Receptor", "Axon", "Synapse", "Myelin"],
  options_ar: null,
  correct_index: 0,
  explanation_en: "Receptors transduce the stimulus.",
  explanation_ar: null,
  is_free_preview: false,
  sort_order: 1,
  ...over,
});

describe("migration 006 (exam config + exam_attempts + certificates)", () => {
  it("adds the exam config columns to courses, pass mark defaulting to 75", () => {
    expect(migration006).toContain("add column if not exists exam_question_count");
    expect(migration006).toContain("add column if not exists exam_pass_pct");
    expect(migration006).toContain("default 75");
    expect(migration006).not.toContain("default 70");
  });

  it("creates exam_attempts with the specified columns and constraints", () => {
    expect(migration006).toContain("create table if not exists public.exam_attempts");
    expect(migration006).toContain("user_id uuid not null references public.profiles(id) on delete cascade");
    expect(migration006).toContain("module_id uuid not null references public.courses(id) on delete cascade");
    expect(migration006).toContain("score integer not null default 0");
    expect(migration006).toContain("total integer not null");
    expect(migration006).toContain("passed boolean not null default false");
    expect(migration006).toContain("answers jsonb not null default '[]'::jsonb");
    expect(migration006).toContain("created_at timestamptz not null default now()");
  });

  it("creates certificates with one-per-module-per-student uniqueness and RLS", () => {
    expect(migration006).toContain("create table if not exists public.certificates");
    expect(migration006).toContain("exam_attempt_id uuid references public.exam_attempts(id) on delete set null");
    expect(migration006).toContain("student_name text not null");
    expect(migration006).toContain("issued_at timestamptz not null default now()");
    expect(migration006).toContain("r2_pdf_key text not null");
    expect(migration006).toContain("certificates_user_module_unique");
    expect(migration006).toContain("on public.certificates (user_id, module_id)");
    expect(migration006).toContain("Users can view their own certificates");
    // No client insert policy: certificates are only ever issued by the server.
    expect(migration006).not.toContain("insert their own certificates");
  });

  it("enables RLS with own-insert / own-select policies and the indexes", () => {
    expect(migration006).toContain("enable row level security");
    expect(migration006).toContain("Users can insert their own exam attempts");
    expect(migration006).toContain("Users can view their own exam attempts");
    expect(migration006).toContain("exam_attempts_user_module_idx");
    expect(migration006).toContain("(user_id, module_id)");
    expect(migration006).toContain("exam_attempts_module_idx");
    expect(migration006).toContain("certificates_user_idx");
    expect(migration006).toContain("certificates_module_idx");
  });

  it("is idempotent", () => {
    expect(migration006).toContain("if not exists");
    expect(migration006).toContain("drop policy if exists");
  });
});

describe("the 90% gate", () => {
  it("opens at exactly 90% and stays locked below it", () => {
    expect(examGate(9, 10).unlocked).toBe(true);
    expect(examGate(9, 10).pct).toBe(90);
    expect(examGate(8, 10).unlocked).toBe(false);
    expect(examGate(8, 10).remaining).toBe(2);
  });

  it("needs all lessons when the module is small (2/3 is only 67%)", () => {
    expect(examGate(2, 3).unlocked).toBe(false);
    expect(examGate(3, 3).unlocked).toBe(true);
  });

  it("stays locked with no lessons at all", () => {
    const gate = examGate(0, 0);
    expect(gate.unlocked).toBe(false);
    expect(gate.pct).toBe(0);
  });
});

describe("exam-set building", () => {
  const bank = [
    makeQuestion({ id: "q1" }),
    makeQuestion({ id: "q2" }),
    makeQuestion({ id: "q3" }),
    makeQuestion({ id: "q4" }),
    makeQuestion({ id: "q5" }),
  ];

  it("takes N questions, shuffled, with no duplicates", () => {
    const set = buildExamSet(bank, 3, 42);
    expect(set).toHaveLength(3);
    expect(new Set(set.map((q) => q.id)).size).toBe(3);
    expect(buildExamSet(bank, 3, 42).map((q) => q.id)).toEqual(set.map((q) => q.id));
  });

  it("uses the whole bank when the count is unset, zero, or larger than the bank", () => {
    expect(buildExamSet(bank, null, 1)).toHaveLength(5);
    expect(buildExamSet(bank, undefined, 1)).toHaveLength(5);
    expect(buildExamSet(bank, 0, 1)).toHaveLength(5);
    expect(buildExamSet(bank, 99, 1)).toHaveLength(5);
  });

  it("never invents questions for an empty bank", () => {
    expect(buildExamSet([], 10, 1)).toEqual([]);
  });
});

describe("server-side pass/fail", () => {
  it("passes at exactly 75% and fails below it", () => {
    expect(examPassed(3, 4, 75)).toBe(true);
    expect(examPassed(2, 4, 75)).toBe(false);
    expect(examPassed(15, 20, 75)).toBe(true);
    expect(examPassed(14, 20, 75)).toBe(false);
  });

  it("defaults to 75% when the module has no pass mark configured", () => {
    expect(examPassed(3, 4, null)).toBe(true);
    expect(examPassed(2, 4, undefined)).toBe(false);
  });

  it("never passes an empty exam", () => {
    expect(examPassed(0, 0, 75)).toBe(false);
  });
});

describe("lessons to revise after a fail", () => {
  it("lists each lesson with a wrong answer once, in order", () => {
    const lessonOf = new Map([
      ["q1", "lesson-a"],
      ["q2", "lesson-a"],
      ["q3", "lesson-b"],
    ]);
    const scored = [
      { question_id: "q1", correct: false },
      { question_id: "q2", correct: false },
      { question_id: "q3", correct: true },
    ];
    expect(lessonsToRevise(scored, lessonOf)).toEqual(["lesson-a"]);
  });

  it("is empty when everything was correct", () => {
    const lessonOf = new Map([["q1", "lesson-a"]]);
    expect(lessonsToRevise([{ question_id: "q1", correct: true }], lessonOf)).toEqual([]);
  });
});

describe("certificate row upsert (one per module per student)", () => {
  it("builds the row with the UNIQUE (user_id, module_id) conflict key", () => {
    const { row, onConflict } = buildCertificateUpsertRow({
      userId: "user-1",
      moduleId: "module-1",
      examAttemptId: "attempt-1",
      studentName: "Youssef El-Nahas",
      r2PdfKey: "certificates/user-1/cns-2026-11-28.pdf",
    });
    expect(onConflict).toBe("user_id,module_id");
    expect(row.user_id).toBe("user-1");
    expect(row.module_id).toBe("module-1");
    expect(row.exam_attempt_id).toBe("attempt-1");
    expect(row.student_name).toBe("Youssef El-Nahas");
    expect(row.r2_pdf_key).toBe("certificates/user-1/cns-2026-11-28.pdf");
    expect(row.issued_at).toBeTruthy();
  });

  it("derives a stable certificate code and R2 key", () => {
    expect(certificateCode("12345678-aaaa-bbbb-cccc-000000000000", "2026-11-28T10:00:00Z")).toBe(
      "LB-2026-12345678"
    );
    expect(certificateR2Key("user-1", "cns", new Date("2026-11-28T10:00:00.000Z"))).toBe(
      "certificates/user-1/cns-2026-11-28T10-00-00-000Z.pdf"
    );
  });

  it("falls back to the email local part when the name cannot be printed", () => {
    expect(certificateDisplayName("Youssef El-Nahas", "youssef@elnahas.pp.ua")).toBe(
      "Youssef El-Nahas"
    );
    expect(certificateDisplayName("يوسف النحاس", "youssef@elnahas.pp.ua")).toBe("youssef");
    expect(certificateDisplayName("", "youssef@elnahas.pp.ua")).toBe("youssef");
    expect(certificateDisplayName(null, "")).toBe("LearnBody Student");
  });
});

describe("certificate PDF generation", () => {
  // pdf-lib Flate-compresses content streams and writes text as hex
  // strings, so the drawn text is only visible after inflating the
  // stream objects and decoding the <...> hex strings.
  function pdfText(bytes: Uint8Array): string {
    const raw = Buffer.from(bytes);
    const parts: string[] = [];
    let idx = 0;
    for (;;) {
      const s = raw.indexOf(Buffer.from("stream\n"), idx);
      if (s === -1) break;
      const e = raw.indexOf(Buffer.from("\nendstream"), s);
      if (e === -1) break;
      const chunk = raw.subarray(s + "stream\n".length, e);
      try {
        parts.push(inflateSync(chunk).toString("latin1"));
      } catch {
        parts.push(chunk.toString("latin1"));
      }
      idx = e + 1;
    }
    const joined = parts.join("\n");
    const decoded = joined.replace(/<([0-9A-Fa-f\s]+)>/g, (_m, hex: string) => {
      const clean = hex.replace(/\s+/g, "");
      if (clean.length % 2 !== 0) return "";
      return Buffer.from(clean, "hex").toString("latin1");
    });
    return `${joined}\n${decoded}`;
  }

  it("produces a valid PDF with the student name, module and certificate code", async () => {
    const bytes = await buildCertificatePdf({
      studentName: "Youssef El-Nahas",
      moduleTitle: "Central Nervous System",
      issuedAt: new Date("2026-11-28T10:00:00Z"),
      certificateId: "12345678-aaaa-bbbb-cccc-000000000000",
    });
    expect(bytes.length).toBeGreaterThan(1000);
    const text = new TextDecoder("latin1").decode(bytes);
    expect(text.startsWith("%PDF-")).toBe(true);
    const drawn = pdfText(bytes);
    expect(drawn).toContain("LearnBody");
    expect(drawn).toContain("Youssef El-Nahas");
    expect(drawn).toContain("Central Nervous System");
    expect(drawn).toContain("LB-2026-12345678");
    // Brand colours, drawn L mark — and never the retired seal.
    expect(drawn).not.toContain("seal");
  });
});

describe("final-exam i18n", () => {
  it("keeps the exam keys aligned between EN and AR", () => {
    expect(Object.keys(ar.exam).sort()).toEqual(Object.keys(en.exam).sort());
  });

  it("has the pass/fail, retake, certificate and 90% strings in both languages", () => {
    for (const dict of [en, ar]) {
      expect(dict.exam.passed).toBeTruthy();
      expect(dict.exam.failed).toBeTruthy();
      expect(dict.exam.retake).toBeTruthy();
      expect(dict.exam.downloadCertificate).toBeTruthy();
      expect(dict.exam.certificateReady).toBeTruthy();
      expect(dict.exam.passMark).toContain("{pct}");
      expect(dict.exam.questionsCount).toContain("{n}");
      expect(dict.exam.lockedDesc).toContain("{remaining}");
      expect(dict.exam.progressLabel).toContain("{completed}");
      expect(dict.exam.youScored).toContain("{score}");
      expect(dict.exam.youScored).toContain("{total}");
      expect(dict.exam.issuedLabel).toContain("{date}");
      expect(dict.library.certificatesTitle).toBeTruthy();
      expect(dict.library.certificateIssued).toContain("{date}");
    }
  });
});

describe("final-exam wiring (source checks)", () => {
  it("the exam page loads via getModuleExamPage and renders FinalExamQuiz", () => {
    const page = read("app/modules/[slug]/exam/page.tsx");
    expect(page).toContain("getModuleExamPage");
    expect(page).toContain("FinalExamQuiz");
    expect(page).toContain("gate.unlocked");
    const catalog = read("lib/data/catalog.ts");
    expect(catalog).toContain("getModuleExamPage");
    expect(catalog).toContain("buildExamSet");
    expect(catalog).toContain("exam_question_count");
  });

  it("the attempt API recomputes the score, enforces the 90% gate and ownership, and issues the certificate on passing", () => {
    const api = read("app/api/exams/attempt/route.ts");
    expect(api).toContain("scoreAttempt");
    expect(api).toContain("examGate");
    expect(api).toContain("examPassed");
    expect(api).toContain("exam_attempts");
    expect(api).toContain("buildCertificatePdf");
    expect(api).toContain("putR2Object");
    expect(api).toContain("certificates");
    expect(api).toContain('onConflict');
    expect(api).toContain("questionIds");
    expect(api).toContain("expectedN");
  });

  it("the module page shows the real exam section (no coming-soon shell) and My Library lists certificates", () => {
    const modulePage = read("app/modules/[slug]/page.tsx");
    expect(modulePage).toContain("FinalExamSection");
    expect(modulePage).not.toContain("finalExamSoon");
    expect(modulePage).not.toContain("finalExamComingSoon");
    const library = read("app/my-library/page.tsx");
    expect(library).toContain("certificatesTitle");
    expect(library).toContain("CertificateDownloadButton");
    expect(library).toContain('from("certificates")');
    const download = read("app/api/certificates/[id]/download/route.ts");
    expect(download).toContain("signR2GetUrl");
    expect(download).toContain("cert.user_id !== user.id");
  });

  it("the admin has exam config, certificates and attempts lists", () => {
    const adminCourses = read("app/admin/courses/page.tsx");
    expect(adminCourses).toContain("exam_question_count");
    expect(adminCourses).toContain("exam_pass_pct");
    const adminRoute = read("app/api/admin/courses/route.ts");
    expect(adminRoute).toContain("exam_question_count");
    expect(adminRoute).toContain("exam_pass_pct");
    const shell = read("components/AdminShell.tsx");
    expect(shell).toContain("/admin/exams");
    expect(shell).toContain("/admin/certificates");
    const certsApi = read("app/api/admin/certificates/route.ts");
    expect(certsApi).toContain('from("certificates")');
    const examsApi = read("app/api/admin/exams/route.ts");
    expect(examsApi).toContain('from("exam_attempts")');
  });

  it("no new page or component creates a Supabase browser client", () => {
    for (const rel of [
      "components/FinalExamQuiz.tsx",
      "components/FinalExamSection.tsx",
      "components/CertificateDownloadButton.tsx",
      "app/modules/[slug]/exam/page.tsx",
      "app/api/exams/attempt/route.ts",
      "app/api/certificates/[id]/download/route.ts",
      "app/admin/certificates/page.tsx",
      "app/admin/exams/page.tsx",
      "app/my-library/page.tsx",
    ]) {
      expect(read(rel)).not.toContain("createBrowserSupabaseClient");
    }
  });

  it("the certificate PDF draws text and shapes only — no embedded image, no retired seal", () => {
    const pdf = read("lib/certificate-pdf.ts");
    expect(pdf).toContain("pdf-lib");
    expect(pdf).not.toContain("embedPng");
    expect(pdf).not.toContain("embedJpg");
    expect(pdf).not.toContain("seal");
    expect(pdf).toContain("LearnBody");
  });
});
