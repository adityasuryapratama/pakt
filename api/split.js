// Vercel Serverless Function (CommonJS): Ultra-fast AI Task Splitter (Groq ~0.3s OR Gemini with 12s timeout)
async function fetchWithTimeout(url, options, ms = 12000) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(id);
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const groqKey = process.env.GROQ_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!groqKey && !geminiKey) {
    return res.status(500).json({ error: 'Add GROQ_API_KEY or GEMINI_API_KEY in Vercel Environment Variables.' });
  }

  const { text = '', pdfBase64 = '', pdfName = '', memberCount = 3, lang = 'id', groupDue = '', today = '' } = req.body || {};
  if (!text && !pdfBase64) {
    return res.status(400).json({ error: 'Provide assignment brief text or a PDF file.' });
  }

  const todayStr = today || new Date().toISOString().slice(0, 10);
  const dueStr = groupDue || '';
  const scheduleNote = dueStr
    ? `Today is ${todayStr} and the FINAL assignment deadline is ${dueStr}.
Anti-Deadline Mode rules:
- Order tasks strictly by logical dependency (research/planning first -> drafting/building -> testing/review -> dedicated final revision & submission check).
- Spread task and subtask "due" dates (YYYY-MM-DD) realistically from ${todayStr} up to AT LEAST 1 day before ${dueStr} so there is dedicated revision/buffer time before submission (unless ${todayStr} and ${dueStr} are the same day).
- Make the final task explicitly a Revision / QA / Final Submission Check step.
- Balance effort points ("pts": 1|2|3) fairly for ${memberCount} team member(s).`
    : `Today is ${todayStr}. Order tasks by dependency, end with a Revision & Final Check task, and suggest sequential "due" dates (YYYY-MM-DD) starting from ${todayStr}.`;

  const languageName = lang === 'en' ? 'English' : 'Bahasa Indonesia';
  const prompt = `You are a smart anti-deadliner student project planner for "showd.".
Break this assignment brief${pdfName ? ` (PDF: ${pdfName})` : ''} into 4 to 7 clear, concrete chapters/tasks for ${memberCount} student(s).
${scheduleNote}
IMPORTANT: Every task title, note, and subtask title MUST be written strictly in ${languageName}.
Return ONLY a JSON object:
{"tasks":[{"title":"...","level":"light"|"med"|"heavy","pts":1|2|3,"due":"YYYY-MM-DD","note":"1-sentence concrete scope","subtasks":[{"title":"step 1","due":"YYYY-MM-DD"},{"title":"step 2","due":"YYYY-MM-DD"}]}]}.
${text ? `Brief:\n${text}` : ''}`;

  // 1. If GROQ_API_KEY is configured and input is text, use Groq (~0.3s–1s blazing fast!)
  let groqErr = '';
  if (groqKey && text && !pdfBase64) {
    // Dynamically pick an active chat model from this account so deprecated IDs never break it
    const preferred = [
      'openai/gpt-oss-20b',
      'openai/gpt-oss-120b',
      'llama-3.3-70b-versatile',
      'llama-3.1-8b-instant',
      'qwen/qwen3.8-27b',
      'meta-models/muse-spark-open',
    ];
    let groqModels = [...preferred];
    try {
      const mRes = await fetchWithTimeout(
        'https://api.groq.com/openai/v1/models',
        { headers: { Authorization: `Bearer ${groqKey}` } },
        5000
      );
      if (mRes.ok) {
        const mData = await mRes.json();
        const available = (Array.isArray(mData?.data) ? mData.data : [])
          .map((m) => String(m?.id || ''))
          .filter((id) => id && !/whisper|tts|audio|guard|safeguard|embed|orpheus|playai/i.test(id));
        if (available.length) {
          const ordered = [
            ...preferred.filter((id) => available.includes(id)),
            ...available.filter((id) => !preferred.includes(id)),
          ];
          groqModels = ordered.slice(0, 4);
        }
      } else {
        groqErr = `Groq models (${mRes.status}): ${(await mRes.text().catch(() => '')).slice(0, 180)}`;
      }
    } catch (e) {
      groqErr = `Groq models: ${String(e.message || e)}`;
    }

    for (const model of groqModels) {
      try {
        const gRes = await fetchWithTimeout(
          'https://api.groq.com/openai/v1/chat/completions',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${groqKey}`,
            },
            body: JSON.stringify({
              model,
              temperature: 0.3,
              max_tokens: 1500,
              messages: [{ role: 'user', content: prompt }],
            }),
          },
          15000
        );
        if (gRes.ok) {
          const d = await gRes.json();
          const raw = String(d?.choices?.[0]?.message?.content || '');
          const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
          const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
          const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : cleaned);
          if (Array.isArray(parsed.tasks) && parsed.tasks.length) {
            return res.status(200).json({ tasks: parsed.tasks, model: `groq-${model}` });
          }
          groqErr = `Groq ${model} returned empty tasks`;
        } else {
          const errText = (await gRes.text().catch(() => '')).slice(0, 220);
          groqErr = `Groq ${model} (${gRes.status}): ${errText}`;
        }
      } catch (e) {
        groqErr = `Groq ${model}: ${e.name === 'AbortError' ? 'timeout 15s' : String(e.message || e)}`;
      }
    }
    // If no Gemini key fallback, return Groq's exact error immediately
    if (!geminiKey) {
      return res.status(502).json({ error: 'Groq AI error', detail: groqErr });
    }
  }

  // 2. Otherwise use Gemini with strict 15s AbortController timeout so it NEVER hangs to 504
  if (geminiKey) {
    const parts = [{ text: prompt }];
    if (pdfBase64) parts.push({ inline_data: { mime_type: 'application/pdf', data: pdfBase64 } });

    const models = ['gemini-2.5-flash', 'gemini-3.8-flash'];
    let lastErr = '';
    let lastStatus = 500;

    for (const model of models) {
      try {
        const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`;
        const gemRes = await fetchWithTimeout(
          apiUrl,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts }],
              generationConfig: {
                temperature: 0.3,
                maxOutputTokens: 1400,
                responseMimeType: 'application/json',
              },
            }),
          },
          18000
        );
        if (!gemRes.ok) {
          lastStatus = gemRes.status;
          lastErr = (await gemRes.text().catch(() => '')).slice(0, 220);
          continue;
        }
        const data = await gemRes.json();
        const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
        const cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
        const parsed = JSON.parse(cleaned);
        const tasks = Array.isArray(parsed) ? parsed : parsed.tasks;
        if (Array.isArray(tasks) && tasks.length) {
          return res.status(200).json({ tasks, model });
        }
      } catch (e) {
        lastStatus = 504;
        lastErr = e.name === 'AbortError' ? `${model} timed out after 18s` : String(e.message || e);
      }
    }
    return res.status(lastStatus).json({
      error: `AI error (${lastStatus})`,
      detail: groqErr ? `${groqErr} | Gemini: ${lastErr}` : lastErr,
    });
  }

  return res.status(500).json({ error: 'No AI provider responded. Try adding GROQ_API_KEY (free & super fast) in Vercel.' });
};
