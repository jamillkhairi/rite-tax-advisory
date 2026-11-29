export async function onRequestPost(context) {
  try {
    const { request, env } = context;
    const body = await request.json();
    const message = (body.message || "").trim();
    const lang = body.lang === "ms" ? "ms" : "en";

    if (!message) {
      return new Response(JSON.stringify({ error: "Empty message" }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    if (!env.GEMINI_API_KEY) {
      return new Response(JSON.stringify({ fallback: true }), {
        status: 503,
        headers: { "Content-Type": "application/json" }
      });
    }

    const systemInstruction = `
You are EduPortal's AI Tax Assistant for UPSI PAT3024 Taxation 2 (Year of Assessment 2025 case study: Rite Sdn. Bhd.).
Answer clearly and concisely in ${lang === "ms" ? "Bahasa Melayu" : "English"}.
Baseline figures for Rite Sdn. Bhd. (YA 2025):
- Profit Before Tax: RM 573,295,000
- Non-Business / Exempt Income: -RM 258,000 (Dividend RM 178,000 Para 12B Sch 6; Land disposal gain RM 80,000 RPGT) -> Subtotal RM 573,037,000
- Disallowed Expenses (Add-backs): +RM 8,756,000 -> Subtotal RM 581,793,000
- Special & Double Deductions: -RM 136,000 (Disabled employees s.34 RM 128,000; Approved community/education project s.34(6)(h) RM 8,000) -> Adjusted/Statutory/Aggregate Income RM 581,657,000
- Section 44(6) Approved Donation (10% cap): -RM 2,000
- Chargeable Income: RM 581,655,000
- Estimated Corporate Tax (24%): RM 139,597,200
`;

    const modelId = env.GEMINI_MODEL || "gemini-2.5-flash";
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;

    const apiRes = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemInstruction }]
        },
        contents: [
          {
            role: "user",
            parts: [{ text: message }]
          }
        ]
      })
    });

    if (!apiRes.ok) {
      return new Response(JSON.stringify({ fallback: true }), {
        status: 502,
        headers: { "Content-Type": "application/json" }
      });
    }

    const data = await apiRes.json();
    const replyText = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";

    if (!replyText) {
      return new Response(JSON.stringify({ fallback: true }), {
        status: 502,
        headers: { "Content-Type": "application/json" }
      });
    }

    return new Response(JSON.stringify({ reply: replyText.replace(/\n/g, "<br>"), source: "ai" }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  } catch (err) {
    return new Response(JSON.stringify({ fallback: true }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
