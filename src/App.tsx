import { useState, useRef, useCallback } from "react";
import { Typography } from "@acko/typography";
import { Button } from "@acko/button";
import { Card, CardHeader, CardContent } from "@acko/card";
import { Badge } from "@acko/badge";
import { TextInput } from "@acko/text-input";
import { Dropdown } from "@acko/dropdown";
import { Progress } from "@acko/progress";
import { Separator } from "@acko/separator";
import { Skeleton } from "@acko/skeleton";
import { Alert } from "@acko/alert";
import { Avatar } from "@acko/avatar";

/* ─── Types ─────────────────────────────────────────────────────────── */

type DesignerRole =
  | "product-designer-2"
  | "ux-designer"
  | "ui-designer"
  | "product-designer"
  | "visual-designer"
  | "motion-designer";

interface RoleFilter {
  id: string;
  label: string;
  options: { value: string; label: string }[];
}

interface Candidate {
  resumeFile: File | null;
  linkedinUrl: string;
  portfolioUrl: string;
  filters: Record<string, string>;
}

interface DimensionScore {
  label: string;
  score: number;
  comment: string;
}

interface AssessmentResult {
  candidateName: string;
  overallScore: number;
  recommendation: "Strong Yes" | "Yes" | "Maybe" | "No";
  summary: string;
  dimensions: DimensionScore[];
  strengths: string[];
  gaps: string[];
  interviewQuestions: string[];
}

/* ─── Role config ────────────────────────────────────────────────────── */

const ROLE_LABELS: Record<DesignerRole, string> = {
  "product-designer-2": "Product Designer 2",
  "ux-designer": "UX Designer",
  "ui-designer": "UI Designer",
  "product-designer": "Product Designer",
  "visual-designer": "Visual Designer",
  "motion-designer": "Motion Designer",
};

// JD-derived filter fields per role
const ROLE_FILTERS: Partial<Record<DesignerRole, RoleFilter[]>> = {
  "product-designer-2": [
    {
      id: "experience",
      label: "Years of experience",
      options: [
        { value: "under-2", label: "Under 2 years" },
        { value: "2-4", label: "2–4 years" },
        { value: "4-6", label: "4–6 years ✓ Target range" },
        { value: "6-plus", label: "6+ years" },
      ],
    },
    {
      id: "ownership",
      label: "Sustained product area ownership (2+ yrs)",
      options: [
        { value: "yes-2plus", label: "Yes, 2+ years" },
        { value: "yes-under2", label: "Yes, but under 2 years" },
        { value: "no", label: "No — project-based only" },
        { value: "unknown", label: "Unknown / unclear from resume" },
      ],
    },
    {
      id: "craft",
      label: "Craft fluency",
      options: [
        { value: "both", label: "Strong in both interaction & visual" },
        { value: "interaction-only", label: "Primarily interaction / UX" },
        { value: "visual-only", label: "Primarily visual / UI" },
        { value: "unknown", label: "Unknown" },
      ],
    },
    {
      id: "domain",
      label: "Domain background",
      options: [
        { value: "insurance-fintech", label: "Insurance / Fintech ⭐ Bonus" },
        { value: "regulated", label: "Other regulated industry" },
        { value: "consumer-tech", label: "Consumer tech / startup" },
        { value: "other", label: "Other / unclear" },
      ],
    },
    {
      id: "ai-tools",
      label: "Uses AI tools in design workflow",
      options: [
        { value: "yes", label: "Yes, actively ⭐ Bonus" },
        { value: "mentioned", label: "Mentioned but unclear" },
        { value: "no", label: "No evidence" },
      ],
    },
  ],
};

// Role requirement summary shown under the dropdown
const ROLE_BRIEF: Partial<Record<DesignerRole, { must: string[]; bonus: string[] }>> = {
  "product-designer-2": {
    must: [
      "4–6 yrs experience, 2+ yrs owning a product area",
      "Fluent in both interaction AND visual design",
      "Systems thinking: IA, onboarding, design system",
      "Collaborates with PM & Eng as equal decision-maker",
      "Can clearly articulate design rationale",
    ],
    bonus: [
      "Insurance / fintech domain",
      "AI tools in workflow",
      "Growth design background",
      "Prototyping or light coding",
    ],
  },
};

async function assessCandidate(
  candidate: Candidate,
  role: DesignerRole
): Promise<AssessmentResult> {
  const formData = new FormData();
  if (candidate.resumeFile) formData.append("resume", candidate.resumeFile);
  formData.append("linkedinUrl", candidate.linkedinUrl);
  formData.append("portfolioUrl", candidate.portfolioUrl);
  formData.append("role", role);
  formData.append("filters", JSON.stringify(candidate.filters));

  const res = await fetch("/api/assess", { method: "POST", body: formData });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Assessment failed" }));
    throw new Error(err.error ?? "Assessment failed");
  }
  return res.json();
}

/* ─── Sub-components ─────────────────────────────────────────────────── */

function scoreColor(score: number): "green" | "orange" | "gray" {
  if (score >= 80) return "green";
  if (score >= 65) return "orange";
  return "gray";
}

function recColor(rec: AssessmentResult["recommendation"]): "green" | "blue" | "orange" | "gray" {
  const map = { "Strong Yes": "green", Yes: "blue", Maybe: "orange", No: "gray" } as const;
  return map[rec];
}

function getInitials(name: string) {
  return name.split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase();
}

function RoleBriefCard({ role }: { role: DesignerRole }) {
  const brief = ROLE_BRIEF[role];
  if (!brief) return null;
  return (
    <div className="rounded-xl bg-blue-50 border border-blue-100 p-4 space-y-3">
      <Typography variant="label-md" className="text-blue-700">Role Requirements</Typography>
      <div>
        <Typography variant="caption" className="text-blue-600 uppercase tracking-wide font-semibold mb-1.5 block">Must have</Typography>
        <ul className="space-y-1">
          {brief.must.map((m) => (
            <li key={m} className="flex gap-2 items-start">
              <span className="text-blue-400 shrink-0 mt-0.5">•</span>
              <Typography variant="caption" className="text-blue-800">{m}</Typography>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <Typography variant="caption" className="text-blue-600 uppercase tracking-wide font-semibold mb-1.5 block">Bonus signals ⭐</Typography>
        <ul className="space-y-1">
          {brief.bonus.map((b) => (
            <li key={b} className="flex gap-2 items-start">
              <span className="text-blue-300 shrink-0 mt-0.5">○</span>
              <Typography variant="caption" className="text-blue-700">{b}</Typography>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function DropZone({ file, onFile }: { file: File | null; onFile: (f: File) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const f = e.dataTransfer.files[0];
      if (f) onFile(f);
    },
    [onFile]
  );

  return (
    <div
      className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors ${
        dragging ? "border-blue-500 bg-blue-50"
        : file ? "border-green-500 bg-green-50"
        : "border-gray-300 hover:border-gray-400 bg-gray-50"
      }`}
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      onClick={() => inputRef.current?.click()}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.doc,.docx"
        className="hidden"
        onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
      />
      {file ? (
        <div className="flex flex-col items-center gap-2">
          <div className="w-9 h-9 rounded-full bg-green-100 flex items-center justify-center">
            <svg className="w-5 h-5 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <Typography variant="body-sm">{file.name}</Typography>
          <Typography variant="caption" color="secondary">{(file.size / 1024).toFixed(0)} KB — click to replace</Typography>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2">
          <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center">
            <svg className="w-5 h-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
            </svg>
          </div>
          <Typography variant="body-sm" color="secondary">Drop resume here or click to upload</Typography>
          <Typography variant="caption" color="secondary">PDF, DOC, DOCX up to 10 MB</Typography>
        </div>
      )}
    </div>
  );
}

function AssessmentSkeleton() {
  return (
    <div className="space-y-4 p-2">
      <Skeleton className="h-8 w-48 rounded" />
      <Skeleton className="h-4 w-full rounded" />
      <Skeleton className="h-4 w-3/4 rounded" />
      <div className="grid grid-cols-1 gap-3 mt-6">
        {[...Array(5)].map((_, i) => (
          <Skeleton key={i} className="h-14 w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}

function ResultsPanel({ result, role, onReset }: {
  result: AssessmentResult;
  role: DesignerRole;
  onReset: () => void;
}) {
  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <Avatar initials={getInitials(result.candidateName)} size="lg" />
          <div>
            <Typography variant="heading-md">{result.candidateName}</Typography>
            <Typography variant="body-sm" color="secondary">Assessed for {ROLE_LABELS[role]}</Typography>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <Typography variant="caption" color="secondary">Overall Score</Typography>
            <Typography variant="heading-lg">
              {result.overallScore}<span className="text-sm font-normal text-gray-400">/100</span>
            </Typography>
          </div>
          <Badge color={recColor(result.recommendation)}>{result.recommendation}</Badge>
        </div>
      </div>

      <Separator />
      <Typography variant="body-sm" color="secondary">{result.summary}</Typography>
      <Separator />

      <div>
        <Typography variant="heading-sm" className="mb-4">Dimension Breakdown</Typography>
        <div className="space-y-4">
          {result.dimensions.map((d) => (
            <div key={d.label}>
              <div className="flex items-center justify-between mb-1">
                <Typography variant="label-md">{d.label}</Typography>
                <Badge color={scoreColor(d.score)} variant="solid">{d.score}</Badge>
              </div>
              <Progress value={d.score} max={100} size="sm" className="mb-1" />
              <Typography variant="caption" color="secondary">{d.comment}</Typography>
            </div>
          ))}
        </div>
      </div>

      <Separator />

      <div className="grid grid-cols-2 gap-5">
        <div>
          <Typography variant="heading-sm" className="mb-3">Strengths</Typography>
          <ul className="space-y-2">
            {result.strengths.map((s) => (
              <li key={s} className="flex gap-2 items-start">
                <span className="text-green-500 mt-0.5 shrink-0">✓</span>
                <Typography variant="body-sm">{s}</Typography>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <Typography variant="heading-sm" className="mb-3">Gaps</Typography>
          <ul className="space-y-2">
            {result.gaps.map((g) => (
              <li key={g} className="flex gap-2 items-start">
                <span className="text-orange-400 mt-0.5 shrink-0">○</span>
                <Typography variant="body-sm">{g}</Typography>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <Separator />

      <div>
        <Typography variant="heading-sm" className="mb-3">Suggested Interview Questions</Typography>
        <ol className="space-y-2 list-decimal list-inside">
          {result.interviewQuestions.map((q) => (
            <li key={q}>
              <Typography variant="body-sm" as="span">{q}</Typography>
            </li>
          ))}
        </ol>
      </div>

      <div className="pt-2">
        <Button variant="secondary" onClick={onReset}>Assess Another Candidate</Button>
      </div>
    </div>
  );
}

/* ─── Main App ───────────────────────────────────────────────────────── */

const ROLE_OPTIONS = Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label }));
type AppState = "input" | "loading" | "result";

export default function App() {
  const [state, setState] = useState<AppState>("input");
  const [candidate, setCandidate] = useState<Candidate>({
    resumeFile: null,
    linkedinUrl: "",
    portfolioUrl: "",
    filters: {},
  });
  const [role, setRole] = useState<DesignerRole>("product-designer-2");
  const [result, setResult] = useState<AssessmentResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const roleFilters = ROLE_FILTERS[role] ?? [];

  const handleRoleChange = (v: string | string[]) => {
    setRole((Array.isArray(v) ? v[0] : v) as DesignerRole);
    setCandidate((c) => ({ ...c, filters: {} }));
  };

  const canAssess =
    candidate.resumeFile !== null ||
    candidate.linkedinUrl.trim() !== "" ||
    candidate.portfolioUrl.trim() !== "";

  const handleAssess = async () => {
    if (!canAssess) return;
    setError(null);
    setState("loading");
    try {
      const r = await assessCandidate(candidate, role);
      setResult(r);
      setState("result");
    } catch {
      setError("Assessment failed. Please try again.");
      setState("input");
    }
  };

  const handleReset = () => {
    setCandidate({ resumeFile: null, linkedinUrl: "", portfolioUrl: "", filters: {} });
    setResult(null);
    setState("input");
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center">
              <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
              </svg>
            </div>
            <div>
              <Typography variant="heading-sm">DesignHire</Typography>
              <Typography variant="caption" color="secondary">Designer Recruitment Tool</Typography>
            </div>
          </div>
          <Badge color="blue">HR Internal</Badge>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-10">
        <div className="grid grid-cols-5 gap-8">

          {/* ── Left: input form ── */}
          <div className="col-span-2 space-y-5">
            <div>
              <Typography variant="heading-md">Assess a Designer</Typography>
              <Typography variant="body-sm" color="secondary" className="mt-1">
                Upload a resume, portfolio, or LinkedIn to get an instant eligibility assessment.
              </Typography>
            </div>

            <Card>
              <CardContent className="p-5 space-y-5">

                {/* Role selector */}
                <Dropdown
                  label="Designer Role"
                  options={ROLE_OPTIONS}
                  value={role}
                  onChange={handleRoleChange}
                  placeholder="Select designer role"
                />

                {/* Role brief */}
                <RoleBriefCard role={role} />

                <Separator />

                {/* Resume */}
                <div>
                  <Typography variant="label-md" className="mb-2 block">Resume</Typography>
                  <DropZone
                    file={candidate.resumeFile}
                    onFile={(f) => setCandidate((c) => ({ ...c, resumeFile: f }))}
                  />
                </div>

                <Separator />

                {/* LinkedIn + Portfolio */}
                <TextInput
                  label="LinkedIn Profile"
                  placeholder="linkedin.com/in/username"
                  value={candidate.linkedinUrl}
                  onChange={(v) => setCandidate((c) => ({ ...c, linkedinUrl: v }))}
                />

                <TextInput
                  label="Portfolio / Behance / Dribbble"
                  placeholder="behance.net/username"
                  value={candidate.portfolioUrl}
                  onChange={(v) => setCandidate((c) => ({ ...c, portfolioUrl: v }))}
                />

                {/* Role-specific JD filters */}
                {roleFilters.length > 0 && (
                  <>
                    <Separator />
                    <div>
                      <Typography variant="label-md" className="mb-3 block">Screening Filters</Typography>
                      <div className="space-y-3">
                        {roleFilters.map((f) => (
                          <Dropdown
                            key={f.id}
                            label={f.label}
                            options={f.options}
                            value={candidate.filters[f.id] ?? ""}
                            onChange={(v) =>
                              setCandidate((c) => ({
                                ...c,
                                filters: { ...c.filters, [f.id]: (Array.isArray(v) ? v[0] : v) as string },
                              }))
                            }
                            placeholder="Select…"
                          />
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {error && <Alert variant="error">{error}</Alert>}

                <Button
                  variant="primary"
                  className="w-full"
                  disabled={!canAssess || state === "loading"}
                  onClick={handleAssess}
                >
                  {state === "loading" ? "Assessing…" : "Assess Candidate"}
                </Button>

                {!canAssess && (
                  <Typography variant="caption" color="secondary" align="center">
                    Add at least one input to assess
                  </Typography>
                )}
              </CardContent>
            </Card>
          </div>

          {/* ── Right: results panel ── */}
          <div className="col-span-3">
            <Card className="min-h-96">
              <CardHeader className="px-6 py-4 border-b border-gray-100">
                <Typography variant="heading-sm">
                  {state === "result" ? "Assessment Results" : "Results"}
                </Typography>
              </CardHeader>
              <CardContent className="p-6">
                {state === "input" && (
                  <div className="flex flex-col items-center justify-center py-16 text-center">
                    <div className="w-16 h-16 rounded-2xl bg-gray-100 flex items-center justify-center mb-4">
                      <svg className="w-8 h-8 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                    </div>
                    <Typography variant="body-sm" color="secondary" className="max-w-xs">
                      Upload a resume or add a LinkedIn / portfolio link, then click "Assess Candidate" to see the evaluation.
                    </Typography>
                  </div>
                )}
                {state === "loading" && <AssessmentSkeleton />}
                {state === "result" && result && (
                  <ResultsPanel result={result} role={role} onReset={handleReset} />
                )}
              </CardContent>
            </Card>
          </div>

        </div>

        {state === "input" && (
          <div className="mt-10">
            <Separator />
            <div className="mt-8 grid grid-cols-3 gap-6 text-center">
              {[
                { icon: "📄", title: "Upload inputs", desc: "Drop a resume PDF, add a portfolio URL or LinkedIn profile." },
                { icon: "🤖", title: "AI assessment", desc: "Evaluated against the specific role JD and scoring criteria." },
                { icon: "📊", title: "Get a report", desc: "Scores per dimension, strengths, gaps, and interview questions." },
              ].map((s) => (
                <div key={s.title}>
                  <div className="text-3xl mb-2">{s.icon}</div>
                  <Typography variant="label-md">{s.title}</Typography>
                  <Typography variant="caption" color="secondary" className="mt-1">{s.desc}</Typography>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
