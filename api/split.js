// Vercel Serverless Function: Real Gemini AI Task & Sub-step Breakdown (Text + PDF!)
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY is not configured in Vercel Environment Variables.' });
  }

  try {
    const { text = '', pdfBase64 = '', pdfName = '', memberCount = 3, lang = 'id' } = req.body || {};
    if (!text && !pdfBase64) {
      return res.status(400).json({ error: 'Provide assignment brief text or a PDF file.' });
    }

    const languageName = lang === 'en' ? 'English' : 'Bahasa Indonesia';
    const prompt = `You are an expert student project planner for a university group app called "pakt.".
Analyze the provided assignment brief (and/or attached PDF document "${pdfName}") and break it down into concrete, fair, actionable tasks for a team of ${memberCount} students.

Rules:
- Respond strictly in ${languageName}.
- Return ONLY a valid JSON array (no markdown fences, no commentary).
- Create between 4 and 8 distinct tasks covering the full project end-to-end.
- Each task object MUST have:
  - "title": short clear chapter/task title (max 60 chars)
  - "level": one of "light", "med", "heavy"
  - "pts": integer weight (1 for light, 2 for med, 3 for heavy)
  - "note": crisp 1-sentence scope note explaining what this person owns and how it connects to teammates
  - "subtasks": array of 3 to 4 specific, actionable sub-step strings tailored to THIS exact assignment (never generic boilerplate)

${text ? `Assignment Brief:\n${text}` : ''}`;

    const parts = [{ text: prompt }];
    if (pdfBase64) {
      parts.push({
        inline_data: {
          mime_type: 'application/pdf',
          data: pdfBase64,
        },
      });
    }

    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const gemRes = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: {
          temperature: 0.4,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!gemRes.ok) {
      const errText = await gemRes.text().catch(() => '');
      return res.status(gemRes.status).json({ error: `Gemini API error (${gemRes.status})`, detail: errText.slice(0, 300) });
    }

    const data = await gemRes.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
    const tasks = JSON.parse(cleaned);
    if (!Array.isArray(tasks)) {
      return res.status(500).json({ error: 'Unexpected AI response format.' });
    }

    return res.status(200).json({ tasks });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Failed to generate AI breakdown.' });
  }
}
