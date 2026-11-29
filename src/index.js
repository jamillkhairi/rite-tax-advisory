export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/chat") {
      const corsHeaders = {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type"
      };

      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: corsHeaders });
      }

      if (request.method !== "POST") {
        return new Response(
          JSON.stringify({ fallback: true, error: "Method not allowed" }),
          { status: 405, headers: corsHeaders }
        );
      }

      try {
        let body = {};
        try {
          body = await request.json();
        } catch (_) {
          return new Response(
            JSON.stringify({ fallback: true, error: "Invalid JSON payload" }),
            { status: 400, headers: corsHeaders }
          );
        }

        const message = typeof body.message === "string" ? body.message.trim() : "";
        const lang = body.lang === "ms" ? "ms" : "en";

        if (!message) {
          return new Response(
            JSON.stringify({ fallback: true, error: "Empty message" }),
            { status: 400, headers: corsHeaders }
          );
        }

        if (!env || !env.GEMINI_API_KEY) {
          return new Response(
            JSON.stringify({ fallback: true, error: "Missing GEMINI_API_KEY" }),
            { status: 503, headers: corsHeaders }
          );
        }

        const systemInstruction = [
          "You are EduPortal's AI Tax Assistant for UPSI PAT3024 Taxation 2 (Year of Assessment 2025 case study: Rite Sdn. Bhd.).",
          `Respond clearly, accurately, and concisely in ${lang === "ms" ? "Bahasa Melayu" : "English"}.`,
          "Use clean HTML formatting when helpful (such as <b>bold</b> and <br> line breaks; avoid raw markdown tables that break small chat bubbles).",
          "Reference relevant Malaysian Income Tax Act 1967 sections, Public Rulings (PR/KU), or working paper notes when applicable.",
          "Core YA 2025 figures for Rite Sdn. Bhd.:",
          "- Profit Before Tax: RM 573,295,000",
          "- Non-Business / Exempt Income deduction: -RM 258,000 (Dividend RM 178,000 Para 12B Sch 6; Land disposal gain RM 80,000 RPGT) -> Subtotal RM 573,037,000",
          "- Disallowed Expenses (Add-backs): +RM 8,756,000 -> Subtotal RM 581,793,000",
          "- Special & Double Deductions: -RM 136,000 (Disabled employees s.34 RM 128,000; Approved community/education project s.34(6)(h) RM 8,000) -> Adjusted/Statutory/Aggregate Income RM 581,657,000",
          "- Section 44(6) Approved Donation (10% cap): -RM 2,000",
          "- Chargeable Income: RM 581,655,000",
          "- Estimated Corporate Tax (24%): RM 139,597,200",
          "If a question asks about details not in the provided summary, state clearly what is verified in the YA 2025 working paper and avoid inventing figures."
        ].join("\n");

        const modelId = (env.GEMINI_MODEL && String(env.GEMINI_MODEL).trim()) || "gemini-2.5-flash";
        const endpoint =
          "https://generativelanguage.googleapis.com/v1beta/models/" +
          encodeURIComponent(modelId) +
          ":generateContent?key=" +
          encodeURIComponent(env.GEMINI_API_KEY);

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 7000);

        let apiRes;
        try {
          apiRes = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({
              systemInstruction: {
                parts: [{ text: systemInstruction }]
              },
              contents: [
                {
                  role: "user",
                  parts: [{ text: message }]
                }
              ],
              generationConfig: {
                temperature: 0.4,
                maxOutputTokens: 700
              }
            })
          });
        } finally {
          clearTimeout(timeout);
        }

        if (!apiRes || !apiRes.ok) {
          return new Response(
            JSON.stringify({ fallback: true, source: "fallback" }),
            { status: 502, headers: corsHeaders }
          );
        }

        const data = await apiRes.json();
        const parts = data?.candidates?.[0]?.content?.parts || [];
        const rawText = parts
          .map((p) => (typeof p.text === "string" ? p.text : ""))
          .join("\n")
          .trim();

        if (!rawText) {
          return new Response(
            JSON.stringify({ fallback: true, source: "fallback" }),
            { status: 502, headers: corsHeaders }
          );
        }

        const formattedReply = rawText
          .replace(/\*\*(.*?)\*\*/g, "<b>$1</b>")
          .replace(/\r?\n/g, "<br>");

        return new Response(
          JSON.stringify({ reply: formattedReply, source: "ai" }),
          { status: 200, headers: corsHeaders }
        );
      } catch (err) {
        return new Response(
          JSON.stringify({ fallback: true, source: "fallback" }),
          { status: 500, headers: corsHeaders }
        );
      }
    }

    if (env && env.ASSETS && typeof env.ASSETS.fetch === "function") {
      return env.ASSETS.fetch(request);
    }

    return new Response("Not found", { status: 404 });
  }
};
