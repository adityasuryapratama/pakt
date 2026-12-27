// Vercel Serverless Function (CommonJS): Fast Gemini AI PDF + Brief Splitter
module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY is missing in Vercel Environment Variables.' });
  }

  try {
    const { text = '', pdfBase64 = '', pdfName = '', memberCount = 3, lang = 'id' } = req.body || {};
    if (!text && !pdfBase64) {
      return res.status(400).json({ error: 'Provide assignment brief text or a PDF file.' });
    }

    const languageName = lang === 'en' ? 'English' : 'Bahasa Indonesia';
    const prompt = `You are a student project planner for "pakt.".
Break this assignment brief${pdfName ? ` (PDF: ${pdfName})` : ''} into 4 to 7 clear, concrete tasks for ${memberCount} students.
Respond strictly in ${languageName}. Return ONLY a JSON array, no markdown.
Each item: { "title": "short task title", "level": "light"|"med"|"heavy", "pts": 1|2|3, "note": "1-sentence scope", "subtasks": ["step 1", "step 2", "step 3"] }.
${text ? `Brief:\n${text}` : ''}`;

    const parts = [{ text: prompt }];
    if (pdfBase64) {
      parts.push({ inline_data: { mime_type: 'application/pdf', data: pdfBase64 } });
    }

    const models = ['gemini-2.5-flash', 'gemini-3.8-flash'];
    let lastErr = '';
    let lastStatus = 500;

    for (const model of models) {
      const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const bodyObj = {
        contents: [{ parts }],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 1400,
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingBudget: 0 },
        },
      };
      const gemRes = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyObj),
      });

      if (!gemRes.ok) {
        lastStatus = gemRes.status;
        lastErr = (await gemRes.text().catch(() => '')).slice(0, 260);
        // Retry without thinkingConfig if model rejects it
        if (lastStatus === 400 && lastErr.includes('thinking')) {
          delete bodyObj.generationConfig.thinkingConfig;
          const retry = await fetch(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(bodyObj),
          });
          if (retry.ok) {
            const d2 = await retry.json();
            const r2 = d2?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
            const t2 = JSON.parse(r2.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim());
            if (Array.isArray(t2) && t2.length) return res.status(200).json({ tasks: t2, model });
          }
        }
        continue;
      }

      const data = await gemRes.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
      const cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
      const tasks = JSON.parse(cleaned);
      if (Array.isArray(tasks) && tasks.length) {
        return res.status(200).json({ tasks, model });
      }
    }

    return res.status(lastStatus).json({ error: `Gemini error (${lastStatus})`, detail: lastErr });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Failed to generate AI breakdown.' });
  }
};
