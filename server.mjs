import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import Anthropic from '@anthropic-ai/sdk';
import { PDFParse } from 'pdf-parse';

const app = express();
app.use(cors());
app.use(express.json());

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
const client = new Anthropic();

const ROLE_LABELS = {
  'product-designer-2': 'Product Designer 2',
  'ux-designer': 'UX Designer',
  'ui-designer': 'UI Designer',
  'product-designer': 'Product Designer',
  'visual-designer': 'Visual Designer',
  'motion-designer': 'Motion Designer',
};

const ROLE_DIMENSIONS = {
  'product-designer-2': [
    'End-to-End Ownership',
    'Interaction & Visual Craft',
    'Systems Thinking',
    'Product Collaboration',
    'Communication & Rationale',
  ],
  'product-designer': [
    'Portfolio Quality',
    'Problem Framing',
    'Visual Craft',
    'Systems Thinking',
    'Collaboration & Process',
  ],
  'ux-designer': [
    'Portfolio Quality',
    'Research & Discovery',
    'Information Architecture',
    'Interaction Design',
    'Visual Execution',
  ],
  'ui-designer': [
    'Visual Craft',
    'Typography',
    'Component Design',
    'Design Systems',
    'UX Awareness',
  ],
  'visual-designer': [
    'Visual Craft',
    'Brand & Identity',
    'Typography',
    'Art Direction',
    'Digital Adaptability',
  ],
  'motion-designer': [
    'Motion Craft',
    'Technical Skills',
    'UI Animation',
    'Storytelling',
    'Collaboration',
  ],
};

// Detailed JD context for roles that have a specific brief
const ROLE_JD = {
  'product-designer-2': `
ROLE: Product Designer 2 at Acko (insurance tech, Bengaluru, on-site)
LEVEL: 4–6 years experience; must have sustained ownership of a product area for at least 2 years.

RESPONSIBILITIES:
- Own design end-to-end for a core product area (Auto, Health, Life, or Growth): research → flows → interaction design → visual design → shipped experience
- Collaborate with Product and Engineering as an equal decision-maker on scope and priorities
- Address structural UX challenges: information architecture, onboarding flows
- Contribute to and evolve the design system and shared patterns
- Participate in design critiques; communicate rationale clearly to stakeholders

MUST-HAVE SIGNALS:
- Fluency in BOTH interaction design and visual design (not one or the other)
- Evidence of sustained product area ownership, not just project work
- Systems thinking: IA, onboarding, design system contribution
- Can walk a room through their reasoning — not just "what" but "why"
- Proficiency with Figma

BONUS SIGNALS (flag if present):
- Insurance, fintech, or regulation-heavy domain experience
- Active use of AI tools in design workflow
- Growth design background
- Data collaboration experience
- Prototyping or light coding ability

SCORING CALIBRATION FOR THIS ROLE:
- End-to-End Ownership: Does their portfolio show full ownership (discovery → shipped) or only handoff artifacts? Penalise heavily if only execution work is shown.
- Interaction & Visual Craft: Must be strong in BOTH. A pure visual portfolio with weak interaction = cap at 65. Pure UX with weak visual = cap at 65.
- Systems Thinking: Look for IA decisions, onboarding work, design system contributions, or component-level thinking. Not just "I used a design system."
- Product Collaboration: Evidence of working with PM/Eng on decisions, not just receiving briefs. Look for phrases like "we decided", "I pushed back", "aligned with eng on".
- Communication & Rationale: Are case studies written with clear reasoning? Do they explain trade-offs? Vague portfolios score low here.
`,
};

const FILTER_LABELS = {
  experience:   { label: 'Years of experience', values: { 'under-2': 'Under 2 years', '2-4': '2–4 years', '4-6': '4–6 years (target range)', '6-plus': '6+ years' } },
  ownership:    { label: 'Sustained product area ownership', values: { 'yes-2plus': 'Yes — 2+ years', 'yes-under2': 'Yes — under 2 years', 'no': 'No — project-based only', 'unknown': 'Unknown/unclear' } },
  craft:        { label: 'Craft fluency', values: { 'both': 'Strong in both interaction & visual', 'interaction-only': 'Primarily interaction/UX', 'visual-only': 'Primarily visual/UI', 'unknown': 'Unknown' } },
  domain:       { label: 'Domain background', values: { 'insurance-fintech': 'Insurance/Fintech (bonus)', 'regulated': 'Other regulated industry', 'consumer-tech': 'Consumer tech/startup', 'other': 'Other/unclear' } },
  'ai-tools':   { label: 'AI tools in workflow', values: { 'yes': 'Yes, actively (bonus)', 'mentioned': 'Mentioned but unclear', 'no': 'No evidence' } },
};

app.post('/api/assess', upload.single('resume'), async (req, res) => {
  const { linkedinUrl, portfolioUrl, role } = req.body;
  const roleLabel = ROLE_LABELS[role] || role;
  const dimensions = ROLE_DIMENSIONS[role] || ROLE_DIMENSIONS['product-designer'];
  const jdContext = ROLE_JD[role] || '';

  let resumeText = '';
  if (req.file) {
    try {
      if (req.file.mimetype === 'application/pdf' || req.file.originalname.endsWith('.pdf')) {
        const parser = new PDFParse({ data: req.file.buffer });
        await parser.loadDocument();
        const result = await parser.getText();
        resumeText = result.text.slice(0, 8000);
      } else {
        resumeText = `[File uploaded: ${req.file.originalname} — text extraction not available for this format]`;
      }
    } catch (e) {
      resumeText = `[Resume uploaded: ${req.file.originalname}, but text extraction failed]`;
    }
  }

  // Parse HR-provided screening filters
  let filters = {};
  try { filters = JSON.parse(req.body.filters || '{}'); } catch { filters = {}; }

  const filterSummary = Object.entries(filters)
    .filter(([, v]) => v)
    .map(([k, v]) => {
      const meta = FILTER_LABELS[k];
      if (!meta) return null;
      const valLabel = meta.values[v] || v;
      return `- ${meta.label}: ${valLabel}`;
    })
    .filter(Boolean)
    .join('\n');

  const hasAnyInput = resumeText || linkedinUrl || portfolioUrl;
  if (!hasAnyInput) {
    return res.status(400).json({ error: 'No candidate inputs provided' });
  }

  const prompt = `You are an expert design recruiter at Acko evaluating a candidate for the ${roleLabel} role.
${jdContext ? `\nROLE BRIEF:\n${jdContext}` : ''}
CANDIDATE INPUTS:
${resumeText ? `RESUME TEXT:\n${resumeText}\n` : 'Resume: Not provided\n'}
LinkedIn: ${linkedinUrl || 'Not provided'}
Portfolio: ${portfolioUrl || 'Not provided'}
${filterSummary ? `\nHR SCREENING OBSERVATIONS (pre-filled by recruiter):\n${filterSummary}\n\nUse these observations as additional confirmed context. Where they contradict the resume, note the discrepancy.` : ''}

Assess this candidate honestly and with calibration — not everyone should score high. Use the role brief above to judge fit specifically against what Acko needs.

Evaluate across these 5 dimensions:
${dimensions.map((d, i) => `${i + 1}. ${d}`).join('\n')}

Return ONLY a valid JSON object with exactly this structure (no markdown, no explanation):
{
  "candidateName": "extract full name from resume text, or 'Candidate' if not found",
  "overallScore": <integer 0-100, weighted average of dimension scores>,
  "recommendation": "<exactly one of: Strong Yes, Yes, Maybe, No>",
  "summary": "<2-3 sentences: honest assessment against this specific role's requirements>",
  "dimensions": [
    {"label": "${dimensions[0]}", "score": <integer 0-100>, "comment": "<specific evidence-based observation tied to role requirements>"},
    {"label": "${dimensions[1]}", "score": <integer 0-100>, "comment": "<specific evidence-based observation tied to role requirements>"},
    {"label": "${dimensions[2]}", "score": <integer 0-100>, "comment": "<specific evidence-based observation tied to role requirements>"},
    {"label": "${dimensions[3]}", "score": <integer 0-100>, "comment": "<specific evidence-based observation tied to role requirements>"},
    {"label": "${dimensions[4]}", "score": <integer 0-100>, "comment": "<specific evidence-based observation tied to role requirements>"}
  ],
  "strengths": ["<specific strength relevant to this role>", "<specific strength relevant to this role>", "<specific strength relevant to this role>"],
  "gaps": ["<specific gap against this role's requirements>", "<specific gap against this role's requirements>", "<specific gap against this role's requirements>"],
  "interviewQuestions": ["<targeted question to probe a gap or validate a strength>", "<targeted question to probe a gap or validate a strength>", "<targeted question to probe a gap or validate a strength>"]
}

General scoring guidance:
- 85-100: Exceptional — rare, clear evidence of exceeding bar
- 70-84: Strong candidate, clear signals of fit
- 55-69: Potential but notable gaps against role requirements
- Below 55: Not a fit, or insufficient information to assess
- If only URLs provided (no resume), keep scores in 50-65 range and note limited information.`;

  try {
    const message = await client.messages.create({
      model: 'claude-opus-4-8',
      max_tokens: 1024,
      messages: [{ role: 'user', content: prompt }],
    });

    const text = message.content[0].type === 'text' ? message.content[0].text.trim() : '';
    const cleaned = text.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
    const result = JSON.parse(cleaned);
    res.json(result);
  } catch (err) {
    console.error('Assessment error:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Assessment failed' });
  }
});

app.listen(3001, () => {
  console.log('DesignHire API running on http://localhost:3001');
});
