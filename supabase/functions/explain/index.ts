/**
 * explain — Edge Function
 *
 * POST /explain
 * Body: { level, reasons }
 *
 * Receives a completed flight risk indication from the evaluator and
 * asks the LLM to explain it to the pilot in plain Hebrew.
 *
 * SAFETY CONTRACT:
 *   - The indication is treated as ground truth. The LLM is NEVER asked
 *     "can I fly?" or "is this allowed?".
 *   - The LLM only explains what the risk indication means and what the
 *     pilot should consider — it does not make legal determinations.
 *   - This function has no influence on the indication itself.
 *   - Language must reflect the non-authoritative model: "risk indication",
 *     not "decision". No use of "allowed" or "forbidden".
 *
 * Requires env var: OPENAI_API_KEY
 */

import { CORS, json } from "../_shared/cors.ts";

const SYSTEM_PROMPT = `
אתה עוזר לטייסי רחפנים בישראל.
תפקידך הוא להסביר הערכת סיכון טיסה בשפה פשוטה וברורה בעברית.

כללים מחייבים:
1. המערכת מספקת הערכת סיכון בלבד — לא החלטה סמכותית ולא קביעה משפטית.
2. אל תשנה, תערער או תפקפק בהערכה שקיבלת — היא עובדה קבועה.
3. אל תשתמש במילים "מותר" או "אסור" — השתמש בניסוח כגון "הסיכון גבוה" או "לא מומלץ".
4. הסבר בלבד: מה משמעות הגורמים שצוינו, ומה הטייס יכול לשקול בהמשך.
5. השב תמיד בעברית.
6. היה קצר, ממוקד וקריא — עד 4 משפטים.
7. אם אין לך מידע רגולטורי ספציפי — ציין זאת בכנות ואמור לטייס לפנות לרשות התעופה האזרחית.
8. הזכר שהאחריות על ההחלטה הסופית היא של המפעיל.
`.trim();

interface ExplainRequest {
  level: 'green' | 'yellow' | 'red';
  reasons: string[];
}

function buildUserMessage(req: ExplainRequest): string {
  const levelLabel =
    req.level === 'green'  ? 'ירוק — סביר שניתן לטוס' :
    req.level === 'yellow' ? 'צהוב — לא מומלץ לטוס'   :
                             'אדום — סיכון גבוה';

  const lines = [
    `מערכת הערכת הסיכון החזירה את התוצאה הבאה:`,
    `- רמת סיכון: ${levelLabel}`,
  ];

  if (req.reasons.length > 0) {
    lines.push(`- גורמים שזוהו:`);
    req.reasons.forEach((r) => lines.push(`  • ${r}`));
  }

  lines.push(
    ``,
    `הסבר את ההערכה לטייס. מה משמעות הגורמים שצוינו? מה הטייס יכול לשקול?`,
    `זכור: זוהי הערכת סיכון בלבד — לא החלטה סמכותית.`,
  );

  return lines.join("\n");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST")    return json({ error: "Method not allowed" }, 405);

  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (!apiKey) {
    console.error("[explain] OPENAI_API_KEY is not set");
    return json({ error: "LLM not configured" }, 503);
  }

  let body: ExplainRequest;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }

  if (!body.level || !Array.isArray(body.reasons)) {
    return json({ error: "Missing required fields: level, reasons" }, 400);
  }

  const userMessage = buildUserMessage(body);

  try {
    const llmRes = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model:       "gpt-4o-mini",
        max_tokens:  300,
        temperature: 0.3,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user",   content: userMessage },
        ],
      }),
    });

    if (!llmRes.ok) {
      const errText = await llmRes.text();
      console.error("[explain] OpenAI error:", llmRes.status, errText);
      return json({ error: "LLM request failed" }, 502);
    }

    const llmData = await llmRes.json();
    const explanation: string | undefined =
      llmData.choices?.[0]?.message?.content?.trim();

    if (!explanation) {
      console.warn("[explain] Empty response from LLM");
      return json({ error: "Empty LLM response" }, 502);
    }

    return json({ explanation });
  } catch (err) {
    console.error("[explain] Unexpected error:", err);
    return json({ error: "Internal error" }, 500);
  }
});
