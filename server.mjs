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
  'ux-designer': 'UX Designer',
  'ui-designer': 'UI Designer',
  'product-designer': 'Product Designer',
  'visual-designer': 'Visual Designer',
  'motion-designer': 'Motion Designer',
};

const ROLE_DIMENSIONS = {
  'product-designer': ['Portfolio Quality', 'Problem Framing', 'Visual Craft', 'Systems Thinking', 'Collaboration & Process'],
  'ux-designer': ['Portfolio Quality', 'Research & Discovery', 'Information Architecture', 'Interaction Design', 'Visual Execution'],
  'ui-designer': ['Visual Craft', 'Typography', 'Component Design', 'Design Systems', 'UX Awareness'],
  'visual-designer': ['Visual Craft', 'Brand & Identity', 'Typography', 'Art Direction', 'Digital Adaptability'],
  'motion-designer': ['Motion Craft', 'Technical Skills', 'UI Animation', 'Storytelling', 'Collaboration'],
};

app.post('/api/assess', upload.single('resume'), async (req, res) => {
  const { linkedinUrl, portfolioUrl, role } = req.body;
  const roleLabel = ROLE_LABELS[role] || role;
  const dimensions = ROLE_DIMENSIONS[role] || ROLE_DIMENSIONS['product-designer'];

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

  const hasAnyInput = resumeText || linkedinUrl || portfolioUrl;
  if (!hasAnyInput) {
    return res.status(400).json({ error: 'No candidate inputs provided' });
  }

  const prompt = `You are an expert design recruiter evaluating a candidate for a ${roleLabel} role at a fast-moving insurance tech company.

CANDIDATE INPUTS:
${resumeText ? `RESUME TEXT:\n${resumeText}\n` : 'Resume: Not provided\n'}
LinkedIn: ${linkedinUrl || 'Not provided'}
Portfolio: ${portfolioUrl || 'Not provided'}

Assess this candidate's suitability for the ${roleLabel} role. Be honest and calibrated — not everyone should score high.

Evaluate across these 5 dimensions specific to this role:
${dimensions.map((d, i) => `${i + 1}. ${d}`).join('\n')}

Return ONLY a valid JSON object with exactly this structure (no markdown, no explanation):
{
  "candidateName": "extract full name from resume text, or 'Candidate' if not found",
  "overallScore": <integer 0-100, weighted average of dimension scores>,
  "recommendation": "<exactly one of: Strong Yes, Yes, Maybe, No>",
  "summary": "<2-3 sentences: honest calibrated assessment based on evidence found>",
  "dimensions": [
    {"label": "${dimensions[0]}", "score": <integer 0-100>, "comment": "<specific evidence-based observation>"},
    {"label": "${dimensions[1]}", "score": <integer 0-100>, "comment": "<specific evidence-based observation>"},
    {"label": "${dimensions[2]}", "score": <integer 0-100>, "comment": "<specific evidence-based observation>"},
    {"label": "${dimensions[3]}", "score": <integer 0-100>, "comment": "<specific evidence-based observation>"},
    {"label": "${dimensions[4]}", "score": <integer 0-100>, "comment": "<specific evidence-based observation>"}
  ],
  "strengths": ["<specific strength from evidence>", "<specific strength from evidence>", "<specific strength from evidence>"],
  "gaps": ["<specific gap or missing signal>", "<specific gap or missing signal>", "<specific gap or missing signal>"],
  "interviewQuestions": ["<targeted question based on gaps>", "<targeted question based on gaps>", "<targeted question based on experience>"]
}

Scoring guidance:
- 85-100: Exceptional, rare
- 70-84: Strong candidate, clear signals
- 55-69: Potential but notable gaps
- Below 55: Not a fit or insufficient information
- If inputs are minimal (only URLs, no resume), keep scores in 50-65 range and note limited information in summary.`;

  try {
    const message = await client.messages.create({
      model: 'claude-opus-4-8',
      max_tokens: 1024,
      messages: [{ role: 'user', content: prompt }],
    });

    const text = message.content[0].type === 'text' ? message.content[0].text.trim() : '';
    // Strip any accidental markdown code fences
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
